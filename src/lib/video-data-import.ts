import z from "zod";
import type { MergedCaption } from "./caption-merge.ts";
import type { CaptionSession } from "./caption-panel-runtime.ts";
import type { ExtensionBookmark } from "./extension-bookmarks.ts";
import { IMPORT_VIDEO_INPUT_SCHEMA } from "./video-data.ts";

/**
 * A change names only what changed, in the shapes of `importVideo`. A bookmark
 * with an id updates the fields given, one without an id is new, and
 * `captions` replaces all the rows.
 */
const VIDEO_CHANGE_SCHEMA = z.object({
  // The tracks the new rows come from
  video: IMPORT_VIDEO_INPUT_SCHEMA.shape.video
    .pick({ vssId1: true, vssId2: true })
    .partial()
    .optional(),
  // Rows replace the old ones in order, so `idx` can be left out.
  captions: z
    .array(
      IMPORT_VIDEO_INPUT_SCHEMA.shape.captions.element.extend({
        idx: z.number().int().optional(),
      }),
    )
    .optional(),
  bookmarks: z
    .array(
      z.object({
        id: z.string().optional(),
        captionIdx: z.number().int().optional(),
        text: z.string().optional(),
        side: z.number().int().optional(),
        offset: z.number().int().optional(),
        translation: z.string().optional(),
        etymology: z.string().optional(),
        notes: z.string().optional(),
      }),
    )
    .optional()
    .default([]),
});

type VideoChange = z.output<typeof VIDEO_CHANGE_SCHEMA>;

type ChangeBookmark = VideoChange["bookmarks"][number];

/**
 * Applies pasted video data to the session. A file whose `video` names a
 * `youtubeId` is a whole video and replaces the session's rows and bookmarks,
 * the way a pull does. Any other file is a change. Throws when nothing can be
 * imported.
 */
export function applyVideoData({
  raw,
  session,
}: {
  raw: string;
  session: CaptionSession;
}): { update: Partial<CaptionSession>; summary: string } {
  const json = JSON.parse(extractJson(raw));
  if (json?.video?.youtubeId !== undefined) {
    const data = IMPORT_VIDEO_INPUT_SCHEMA.parse(json);
    if (data.video.youtubeId !== session.video.youtubeId) {
      throw new Error(
        `The file is for video ${data.video.youtubeId}, not ${session.video.youtubeId}`,
      );
    }
    return applyChange({
      session,
      change: {
        video: { vssId1: data.video.vssId1, vssId2: data.video.vssId2 },
        captions: data.captions,
        bookmarks: data.bookmarks,
      },
      replaceBookmarks: true,
    });
  }
  return applyChange({
    session,
    change: VIDEO_CHANGE_SCHEMA.parse(json),
    replaceBookmarks: false,
  });
}

/** AIs often wrap their JSON in a fenced code block */
function extractJson(text: string): string {
  const match = text.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  return match ? match[1].trim() : text.trim();
}

/**
 * Problems with existing bookmarks reject the whole change, because a partly
 * applied move would scatter them. A new bookmark that doesn't fit its row is
 * only skipped.
 */
function applyChange({
  session,
  change,
  replaceBookmarks,
}: {
  session: CaptionSession;
  change: VideoChange;
  replaceBookmarks: boolean;
}): { update: Partial<CaptionSession>; summary: string } {
  // Track ids without new rows would mislabel the old ones.
  if (change.video && !change.captions) {
    throw new Error(
      `"video" changes the caption tracks, so it needs "captions"`,
    );
  }
  const rows = change.captions
    ? change.captions.map((c, i) => toRow(c, i))
    : session.rows;
  const errors: string[] = [];
  const skipped: string[] = [];
  const existing = new Map(session.bookmarks.map((b) => [b.id, b]));
  const results = new Map<string, ExtensionBookmark>();
  let updated = 0;
  let added = 0;

  for (const entry of change.bookmarks) {
    const bookmark = entry.id ? existing.get(entry.id) : undefined;
    if (bookmark) {
      const moves =
        !!change.captions ||
        entry.captionIdx !== undefined ||
        entry.offset !== undefined ||
        entry.text !== undefined;
      const placed = moves
        ? placeOnRow(rows, {
            captionIdx: entry.captionIdx ?? bookmark.captionIndex,
            offset: entry.offset ?? bookmark.offset,
            text: entry.text ?? bookmark.text,
            side: entry.side ?? bookmark.side,
          })
        : {};
      if (typeof placed === "string") {
        errors.push(placed);
        continue;
      }
      results.set(bookmark.id, {
        ...bookmark,
        ...placed,
        ...pickVocabFields(entry),
      });
      updated++;
      continue;
    }
    if (entry.id && !replaceBookmarks) {
      errors.push(`Unknown bookmark id ${entry.id}`);
      continue;
    }
    if (entry.captionIdx === undefined || entry.text === undefined) {
      skipped.push(`An entry without "captionIdx" or "text"`);
      continue;
    }
    const side = entry.side ?? 0;
    const row = rows[entry.captionIdx];
    const offset =
      entry.offset ??
      (side === 0 ? row?.text1 : row?.text2)?.indexOf(entry.text);
    const placed = placeOnRow(rows, {
      captionIdx: entry.captionIdx,
      offset: offset ?? -1,
      text: entry.text,
      side,
    });
    if (typeof placed === "string") {
      (entry.id ? errors : skipped).push(placed);
      continue;
    }
    // Importing the same result twice would otherwise add every pick again.
    // New rows leave the existing bookmarks' old places meaningless.
    const candidates = change.captions
      ? [...results.values()]
      : [...results.values(), ...session.bookmarks];
    const same = candidates.find(
      (b) =>
        b.captionIndex === placed.captionIndex &&
        b.side === side &&
        b.offset === placed.offset &&
        b.text === placed.text,
    );
    if (same && !replaceBookmarks) {
      results.set(same.id, {
        ...(results.get(same.id) ?? same),
        ...pickVocabFields(entry),
      });
      updated++;
      continue;
    }
    const id = entry.id ?? crypto.randomUUID();
    results.set(id, {
      ...placed,
      id,
      ...pickVocabFields(entry),
      createdAt: new Date().toISOString(),
    });
    added++;
  }

  // Rows that change take every existing bookmark with them, so each one
  // needs its new place.
  let removed = 0;
  const bookmarks: ExtensionBookmark[] = [];
  for (const bookmark of session.bookmarks) {
    const result = results.get(bookmark.id);
    if (result) {
      bookmarks.push(result);
    } else if (replaceBookmarks) {
      removed++;
    } else if (change.captions) {
      errors.push(`"${bookmark.text}" (${bookmark.id}) is missing`);
    } else {
      bookmarks.push(bookmark);
    }
  }
  bookmarks.push(...[...results.values()].filter((b) => !existing.has(b.id)));

  if (errors.length > 0) {
    throw new Error(
      `Nothing imported. ${errors.length} bookmark problems:\n${errors.join("\n")}`,
    );
  }

  const parts = [
    change.captions && `replaced the captions with ${rows.length} rows`,
    updated > 0 && `updated ${updated} bookmarks`,
    added > 0 && `added ${added} bookmarks`,
    removed > 0 && `removed ${removed} bookmarks`,
  ].filter(Boolean);
  const summary =
    (parts.length > 0 ? `Imported: ${parts.join(", ")}` : "Nothing changed") +
    (skipped.length > 0
      ? `\n\n${skipped.length} skipped:\n${skipped.join("\n")}`
      : "");
  return {
    update: change.captions
      ? { ...change.video, rows, bookmarks }
      : { bookmarks },
    summary,
  };
}

function toRow(
  caption: { begin: number; end: number; text1?: string; text2?: string },
  idx: number,
): MergedCaption {
  const text1 = caption.text1 ?? "";
  const text2 = caption.text2 ?? "";
  return {
    idx,
    begin: caption.begin,
    end: caption.end,
    text1,
    text2,
    cue1Indices: [],
    cue2Indices: [],
    text1Segments: [text1],
    text2Segments: [text2],
  };
}

/** Returns the bookmark's place in its row, or why it doesn't fit there */
function placeOnRow(
  rows: MergedCaption[],
  anchor: { captionIdx: number; offset: number; text: string; side: number },
):
  | Pick<
      ExtensionBookmark,
      "captionIndex" | "side" | "offset" | "text" | "context" | "timestamp"
    >
  | string {
  const row = rows[anchor.captionIdx];
  if (!row) {
    return `"${anchor.text}": captionIdx ${anchor.captionIdx} out of range`;
  }
  const rowText = anchor.side === 0 ? row.text1 : row.text2;
  if (
    anchor.offset < 0 ||
    rowText.slice(anchor.offset, anchor.offset + anchor.text.length) !==
      anchor.text
  ) {
    return `"${anchor.text}" not at offset ${anchor.offset} in caption ${anchor.captionIdx}: "${rowText}"`;
  }
  return {
    captionIndex: anchor.captionIdx,
    side: anchor.side,
    offset: anchor.offset,
    text: anchor.text,
    context: rowText,
    timestamp: row.begin,
  };
}

function pickVocabFields(entry: ChangeBookmark) {
  const fields: Pick<ExtensionBookmark, "translation" | "etymology" | "notes"> =
    {};
  if (entry.translation !== undefined) {
    fields.translation = entry.translation;
  }
  if (entry.etymology !== undefined) {
    fields.etymology = entry.etymology;
  }
  if (entry.notes !== undefined) {
    fields.notes = entry.notes;
  }
  return fields;
}
