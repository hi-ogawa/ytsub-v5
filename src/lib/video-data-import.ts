import z from "zod";
import type { MergedCaption } from "./caption-merge.ts";
import type { CaptionSession } from "./caption-panel-runtime.ts";
import type { CaptionSessionBookmark } from "./caption-session-bookmarks.ts";
import { IMPORT_VIDEO_INPUT_SCHEMA } from "./video-data.ts";

/**
 * A change in the shapes of `importVideo`, where each list given replaces the
 * old one and a list left out stays. A bookmark with an id updates the fields
 * given, and one without an id is new.
 */
const VIDEO_CHANGE_SCHEMA = z.object({
  // The video it is for, and the tracks the new rows come from
  video: IMPORT_VIDEO_INPUT_SCHEMA.shape.video
    .pick({ youtubeId: true, vssId1: true, vssId2: true })
    .partial({ youtubeId: true })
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
    .optional(),
});

type VideoChange = z.output<typeof VIDEO_CHANGE_SCHEMA>;

type ChangeBookmark = NonNullable<VideoChange["bookmarks"]>[number];

/** Applies pasted video data to the session. Throws when nothing can be imported. */
export function applyVideoData({
  raw,
  session,
}: {
  raw: string;
  session: CaptionSession;
}): { update: Partial<CaptionSession>; summary: string } {
  const change = VIDEO_CHANGE_SCHEMA.parse(JSON.parse(extractJson(raw)));
  const youtubeId = change.video?.youtubeId;
  if (youtubeId !== undefined && youtubeId !== session.video.youtubeId) {
    throw new Error(
      `The data is for video ${youtubeId}, not ${session.video.youtubeId}`,
    );
  }
  return applyChange({ session, change });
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
}: {
  session: CaptionSession;
  change: VideoChange;
}): { update: Partial<CaptionSession>; summary: string } {
  // Track ids without new rows would mislabel the old ones.
  if (change.video && !change.captions) {
    throw new Error(
      `"video" changes the caption tracks, so it needs "captions"`,
    );
  }
  if (!change.bookmarks) {
    // New rows leave the existing bookmarks' places meaningless.
    if (change.captions && session.bookmarks.length > 0) {
      throw new Error(
        `"captions" needs "bookmarks", to place each bookmark on the new rows`,
      );
    }
    return {
      update: change.captions
        ? { ...pickVssIds(change), rows: change.captions.map(makeCaptionRow) }
        : {},
      summary: change.captions
        ? `Imported: replaced the captions with ${change.captions.length} rows`
        : "Nothing changed",
    };
  }
  const rows = change.captions
    ? change.captions.map(makeCaptionRow)
    : session.rows;
  const errors: string[] = [];
  const skipped: string[] = [];
  const existing = new Map(session.bookmarks.map((b) => [b.id, b]));
  const results = new Map<string, CaptionSessionBookmark>();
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
      const place = moves
        ? checkBookmarkPlace(rows, {
            captionIdx: entry.captionIdx ?? bookmark.captionIndex,
            offset: entry.offset ?? bookmark.offset,
            text: entry.text ?? bookmark.text,
            side: entry.side ?? bookmark.side,
          })
        : {};
      if (typeof place === "string") {
        errors.push(place);
        continue;
      }
      const fields = pickBookmarkVocabFields(entry);
      results.set(bookmark.id, { ...bookmark, ...place, ...fields });
      if (moves || Object.keys(fields).length > 0) {
        updated++;
      }
      continue;
    }
    if (entry.id) {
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
    const place = checkBookmarkPlace(rows, {
      captionIdx: entry.captionIdx,
      offset: offset ?? -1,
      text: entry.text,
      side,
    });
    if (typeof place === "string") {
      skipped.push(place);
      continue;
    }
    // A new entry at an existing bookmark's place is that bookmark, which
    // keeps its id when a result repeats the picks of an earlier one. New
    // rows leave the existing bookmarks' old places meaningless.
    const candidates = change.captions
      ? [...results.values()]
      : [...results.values(), ...session.bookmarks];
    const same = candidates.find(
      (b) =>
        b.captionIndex === place.captionIndex &&
        b.side === side &&
        b.offset === place.offset &&
        b.text === place.text,
    );
    if (same) {
      results.set(same.id, {
        ...(results.get(same.id) ?? same),
        ...pickBookmarkVocabFields(entry),
      });
      updated++;
      continue;
    }
    const id = crypto.randomUUID();
    results.set(id, {
      ...place,
      id,
      ...pickBookmarkVocabFields(entry),
      createdAt: new Date().toISOString(),
    });
    added++;
  }

  const bookmarks = [...results.values()];
  const removed = session.bookmarks.filter((b) => !results.has(b.id)).length;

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
      ? { ...pickVssIds(change), rows, bookmarks }
      : { bookmarks },
    summary,
  };
}

function pickVssIds(change: VideoChange) {
  return (
    change.video && {
      vssId1: change.video.vssId1,
      vssId2: change.video.vssId2,
    }
  );
}

function makeCaptionRow(
  caption: { begin: number; end: number; text1: string; text2: string },
  idx: number,
): MergedCaption {
  const { begin, end, text1, text2 } = caption;
  return { idx, begin, end, text1, text2 };
}

/** Returns the bookmark's place in its row, or why it doesn't fit there */
function checkBookmarkPlace(
  rows: MergedCaption[],
  bookmark: { captionIdx: number; offset: number; text: string; side: number },
):
  | Pick<
      CaptionSessionBookmark,
      "captionIndex" | "side" | "offset" | "text" | "context" | "timestamp"
    >
  | string {
  const row = rows[bookmark.captionIdx];
  if (!row) {
    return `"${bookmark.text}": captionIdx ${bookmark.captionIdx} out of range`;
  }
  const rowText = bookmark.side === 0 ? row.text1 : row.text2;
  if (
    bookmark.offset < 0 ||
    rowText.slice(bookmark.offset, bookmark.offset + bookmark.text.length) !==
      bookmark.text
  ) {
    return `"${bookmark.text}" not at offset ${bookmark.offset} in caption ${bookmark.captionIdx}: "${rowText}"`;
  }
  return {
    captionIndex: bookmark.captionIdx,
    side: bookmark.side,
    offset: bookmark.offset,
    text: bookmark.text,
    context: rowText,
    timestamp: row.begin,
  };
}

function pickBookmarkVocabFields(entry: ChangeBookmark) {
  const fields: Pick<
    CaptionSessionBookmark,
    "translation" | "etymology" | "notes"
  > = {};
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
