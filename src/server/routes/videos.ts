import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import z from "zod";
import {
  type ServerSession,
  type ServerVideo,
  IMPORT_VIDEO_INPUT_SCHEMA,
} from "../../lib/video-data.ts";
import { authed } from "../lib/auth.ts";
import { BOOKMARK_BATCH_SIZE, CAPTION_BATCH_SIZE, db } from "../lib/db.ts";
import {
  bookmarksTable,
  captionsTable,
  DATETIME_NOW,
  ISO_NOW,
  videosTable,
} from "../lib/schema.ts";

export const videosRouter = authed.router({
  createVideo: authed
    .input(
      z.object({
        youtubeId: z.string(),
        title: z.string(),
        channelName: z.string().optional().default(""),
        channelId: z.string().optional().default(""),
        duration: z.number().int().optional().default(0),
        vssId1: z.string(),
        vssId2: z.string(),
      }),
    )
    .handler(async ({ input, context }) => {
      const [row] = await db
        .insert(videosTable)
        .values({ ...input, userId: context.userId, editedAt: ISO_NOW })
        .onConflictDoUpdate({
          target: [videosTable.userId, videosTable.youtubeId],
          set: {
            title: input.title,
            channelName: input.channelName,
            channelId: input.channelId,
            duration: input.duration,
            vssId1: input.vssId1,
            vssId2: input.vssId2,
            updatedAt: DATETIME_NOW,
            editedAt: ISO_NOW,
          },
        })
        .returning();
      return row;
    }),

  createCaptions: authed
    .input(
      z.object({
        videoId: z.number().int(),
        captions: z.array(
          z.object({
            idx: z.number().int(),
            begin: z.number(),
            end: z.number(),
            text1: z.string().optional().default(""),
            text2: z.string().optional().default(""),
          }),
        ),
      }),
    )
    .handler(async ({ input, context }) => {
      const video = await db
        .select({ id: videosTable.id })
        .from(videosTable)
        .where(
          and(
            eq(videosTable.id, input.videoId),
            eq(videosTable.userId, context.userId),
          ),
        )
        .get();
      if (!video) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.videoId} not found`,
        });
      }
      if (input.captions.length === 0) {
        return { inserted: 0 };
      }
      const rows = input.captions.map((c) => ({
        videoId: sql.raw(`${input.videoId}`),
        idx: sql.raw(`${c.idx}`),
        begin: sql.raw(`${c.begin}`),
        end: sql.raw(`${c.end}`),
        text1: c.text1,
        text2: c.text2,
      }));
      let inserted = 0;
      for (let i = 0; i < rows.length; i += CAPTION_BATCH_SIZE) {
        const batch = rows.slice(i, i + CAPTION_BATCH_SIZE);
        const result = await db.insert(captionsTable).values(batch).returning();
        inserted += result.length;
      }
      return { inserted };
    }),

  listCaptions: authed
    .input(z.object({ videoId: z.number().int() }))
    .handler(async ({ input, context }) => {
      // Verify video belongs to user
      const video = await db
        .select({ id: videosTable.id })
        .from(videosTable)
        .where(
          and(
            eq(videosTable.id, input.videoId),
            eq(videosTable.userId, context.userId),
          ),
        )
        .get();
      if (!video) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.videoId} not found`,
        });
      }
      return db
        .select()
        .from(captionsTable)
        .where(eq(captionsTable.videoId, input.videoId))
        .orderBy(captionsTable.idx);
    }),

  updateCaption: authed
    .input(
      z.object({
        videoId: z.number().int(),
        idx: z.number().int(),
        text1: z.string().optional(),
        text2: z.string().optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      const { videoId, idx, ...updates } = input;
      const video = await db
        .select({ id: videosTable.id })
        .from(videosTable)
        .where(
          and(
            eq(videosTable.id, videoId),
            eq(videosTable.userId, context.userId),
          ),
        )
        .get();
      if (!video) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${videoId} not found`,
        });
      }
      if (Object.values(updates).every((v) => v === undefined)) {
        throw new ORPCError("BAD_REQUEST", { message: "No fields to update" });
      }
      const [row] = await db
        .update(captionsTable)
        .set(updates)
        .where(
          and(eq(captionsTable.videoId, videoId), eq(captionsTable.idx, idx)),
        )
        .returning();
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Caption ${idx} of video ${videoId} not found`,
        });
      }
      await touchVideo(videoId);
      return row;
    }),

  listVideos: authed
    .input(
      z.object({
        limit: z.number().int().optional().default(20),
        offset: z.number().int().optional().default(0),
        includeArchived: z.boolean().optional().default(false),
      }),
    )
    .handler(
      async ({
        input,
        context,
      }): Promise<{ items: ServerVideo[]; total: number }> => {
        const whereSql = and(
          eq(videosTable.userId, context.userId),
          input.includeArchived ? undefined : isNull(videosTable.archivedAt),
        );
        const [total] = await db
          .select({ count: count() })
          .from(videosTable)
          .where(whereSql);
        const items = await db
          .select()
          .from(videosTable)
          .where(whereSql)
          .orderBy(desc(videosTable.createdAt))
          .limit(input.limit)
          .offset(input.offset);
        return { items, total: total.count };
      },
    ),

  getVideo: authed
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input, context }) => {
      const video = await db
        .select()
        .from(videosTable)
        .where(
          and(
            eq(videosTable.id, input.id),
            eq(videosTable.userId, context.userId),
          ),
        )
        .get();
      if (!video) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.id} not found`,
        });
      }
      const [{ captionCount }] = await db
        .select({ captionCount: count() })
        .from(captionsTable)
        .where(eq(captionsTable.videoId, input.id));
      return { ...video, captionCount };
    }),

  importVideo: authed
    .input(IMPORT_VIDEO_INPUT_SCHEMA)
    .handler(async ({ input, context }) => {
      // Upsert video
      const { syncedEditedAt, ...videoInput } = input.video;
      const editedAt = videoInput.editedAt ?? ISO_NOW;
      const [video] = await db
        .insert(videosTable)
        .values({ ...videoInput, userId: context.userId, editedAt })
        .onConflictDoUpdate({
          target: [videosTable.userId, videosTable.youtubeId],
          set: {
            title: videoInput.title,
            channelName: videoInput.channelName,
            channelId: videoInput.channelId,
            duration: videoInput.duration,
            vssId1: videoInput.vssId1,
            vssId2: videoInput.vssId2,
            updatedAt: DATETIME_NOW,
            editedAt,
          },
          // Comparing in the upsert itself leaves no gap for another push to
          // land between the check and the write
          setWhere: syncedEditedAt
            ? eq(videosTable.editedAt, syncedEditedAt)
            : undefined,
        })
        .returning();
      if (!video) {
        throw new ORPCError("CONFLICT", {
          message: "the server copy changed on another device",
        });
      }

      // A push carries the video's whole bookmark list, so replace it even
      // when the list is empty
      await db
        .delete(bookmarksTable)
        .where(eq(bookmarksTable.videoId, video.id));

      // Most pushes only change bookmarks, so keep the caption rows when they
      // match. D1 bills every rewritten row and its index entries as writes.
      const storedCaptions = await db
        .select({
          id: captionsTable.id,
          idx: captionsTable.idx,
          begin: captionsTable.begin,
          end: captionsTable.end,
          text1: captionsTable.text1,
          text2: captionsTable.text2,
        })
        .from(captionsTable)
        .where(eq(captionsTable.videoId, video.id))
        .orderBy(captionsTable.idx);
      let captionRows: { idx: number; id: number }[] = storedCaptions;
      if (!isSameCaptions(storedCaptions, input.captions)) {
        await db
          .delete(captionsTable)
          .where(eq(captionsTable.videoId, video.id));

        // Insert captions in batches to avoid D1 SQL variable limit
        const rows = input.captions.map((c) => ({
          videoId: sql.raw(`${video.id}`),
          idx: sql.raw(`${c.idx}`),
          begin: sql.raw(`${c.begin}`),
          end: sql.raw(`${c.end}`),
          text1: c.text1,
          text2: c.text2,
        }));
        captionRows = [];
        for (let i = 0; i < rows.length; i += CAPTION_BATCH_SIZE) {
          const batch = rows.slice(i, i + CAPTION_BATCH_SIZE);
          const result = await db
            .insert(captionsTable)
            .values(batch)
            .returning();
          captionRows = captionRows.concat(result);
        }
      }

      // Insert bookmarks (resolve captionIdx → captionId)
      if (input.bookmarks.length > 0) {
        // Build idx → captionId map
        const captionMap = new Map(captionRows.map((c) => [c.idx, c.id]));
        const bookmarkRows = input.bookmarks.map((b) => ({
          id: b.id,
          videoId: sql.raw(`${video.id}`),
          captionId: sql.raw(`${captionMap.get(b.captionIdx) ?? "null"}`),
          text: b.text,
          side: sql.raw(`${b.side}`),
          offset: sql.raw(`${b.offset}`),
          translation: b.translation,
          context: b.context,
          timestamp: sql.raw(`${input.captions[b.captionIdx]?.begin ?? 0}`),
          etymology: b.etymology,
          notes: b.notes,
        }));
        for (let i = 0; i < bookmarkRows.length; i += BOOKMARK_BATCH_SIZE) {
          const batch = bookmarkRows.slice(i, i + BOOKMARK_BATCH_SIZE);
          await db.insert(bookmarksTable).values(batch);
        }
      }

      return {
        videoId: video.id,
        updatedAt: video.updatedAt,
        editedAt: video.editedAt,
        captions: captionRows.length,
        bookmarks: input.bookmarks.length,
      };
    }),

  getFullSession: authed
    .input(z.object({ youtubeId: z.string() }))
    .handler(async ({ input, context }): Promise<ServerSession | null> => {
      const video = await db
        .select()
        .from(videosTable)
        .where(
          and(
            eq(videosTable.youtubeId, input.youtubeId),
            eq(videosTable.userId, context.userId),
          ),
        )
        .get();
      if (!video) {
        return null;
      }
      const videoCaptions = await db
        .select()
        .from(captionsTable)
        .where(eq(captionsTable.videoId, video.id))
        .orderBy(captionsTable.idx);
      const videoBookmarks = await db
        .select()
        .from(bookmarksTable)
        .where(eq(bookmarksTable.videoId, video.id));
      return { video, captions: videoCaptions, bookmarks: videoBookmarks };
    }),

  getVideoEditedAt: authed
    .input(z.object({ youtubeId: z.string() }))
    .handler(async ({ input, context }) => {
      const video = await db
        .select({ editedAt: videosTable.editedAt })
        .from(videosTable)
        .where(
          and(
            eq(videosTable.youtubeId, input.youtubeId),
            eq(videosTable.userId, context.userId),
          ),
        )
        .get();
      return video ? { editedAt: video.editedAt } : null;
    }),

  // Archiving isn't a content edit, so it leaves edited_at alone and
  // the video keeps its place and its sync status
  setArchived: authed
    .input(z.object({ id: z.number().int(), archived: z.boolean() }))
    .handler(async ({ input, context }) => {
      const [row] = await db
        .update(videosTable)
        .set({ archivedAt: input.archived ? ISO_NOW : null })
        .where(
          and(
            eq(videosTable.id, input.id),
            eq(videosTable.userId, context.userId),
          ),
        )
        .returning({ archivedAt: videosTable.archivedAt });
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.id} not found`,
        });
      }
      return row;
    }),

  deleteVideo: authed
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input, context }) => {
      const [row] = await db
        .delete(videosTable)
        .where(
          and(
            eq(videosTable.id, input.id),
            eq(videosTable.userId, context.userId),
          ),
        )
        .returning();
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.id} not found`,
        });
      }
      return row;
    }),
});

/** Mark the video as edited on the server, so the app offers a pull */
export async function touchVideo(videoId: number) {
  await db
    .update(videosTable)
    .set({ updatedAt: DATETIME_NOW, editedAt: ISO_NOW })
    .where(eq(videosTable.id, videoId));
}

type CaptionFields = Pick<
  typeof captionsTable.$inferSelect,
  "idx" | "begin" | "end" | "text1" | "text2"
>;

function isSameCaptions(stored: CaptionFields[], incoming: CaptionFields[]) {
  return (
    stored.length === incoming.length &&
    stored.every((caption, i) => {
      const other = incoming[i];
      return (
        caption.idx === other.idx &&
        caption.begin === other.begin &&
        caption.end === other.end &&
        caption.text1 === other.text1 &&
        caption.text2 === other.text2
      );
    })
  );
}
