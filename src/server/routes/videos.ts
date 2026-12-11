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
    .route({
      description:
        "Creates a video without captions or bookmarks and returns it. When the user already has a video with the same `youtubeId`, it updates that video's details instead.",
    })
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
    .route({
      description:
        "Adds caption rows to the video, next to the ones it has, and returns `{ inserted }`.",
    })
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
    .route({ description: "Returns the video's caption rows in `idx` order." })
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
    .route({
      description:
        "Changes the text of the video's row at `idx` and returns the row. It doesn't move the row's bookmarks, so a fix that changes a bookmarked word or shifts its position needs `bookmarks/updateBookmark` too.",
    })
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
    .route({
      description:
        "Returns `{ items, total }` with the user's videos, most recently added first. Each video has its `editedAt`, and its `archivedAt`, which is `null` for a video that isn't archived. Archived videos are left out unless `includeArchived` is true.",
    })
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
    .route({ description: "Returns the video with its `captionCount`." })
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
    .route({
      description:
        "Replaces the whole video with the captions and bookmarks in the call, or creates it when the server doesn't have it. A bookmark left out is deleted. The video keeps its archived flag. Returns `{ videoId, updatedAt, editedAt, captions, bookmarks }`, where `captions` and `bookmarks` are counts.",
    })
    .input(IMPORT_VIDEO_INPUT_SCHEMA)
    .handler(async ({ input, context }) => {
      // Upsert video
      const editedAt = input.video.editedAt ?? ISO_NOW;
      const [video] = await db
        .insert(videosTable)
        .values({ ...input.video, userId: context.userId, editedAt })
        .onConflictDoUpdate({
          target: [videosTable.userId, videosTable.youtubeId],
          set: {
            title: input.video.title,
            channelName: input.video.channelName,
            channelId: input.video.channelId,
            duration: input.video.duration,
            vssId1: input.video.vssId1,
            vssId2: input.video.vssId2,
            updatedAt: DATETIME_NOW,
            editedAt,
          },
        })
        .returning();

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
    .route({
      description:
        "Returns `{ video, captions, bookmarks }`, the whole video, or `null` when the server doesn't have it. `video.id` is the `videoId` that other calls take, and a bookmark points at its row by `captionId`, which is the row's `id`.",
    })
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
    .route({
      description:
        "Returns `{ editedAt }`, or `null` when the server doesn't have the video.",
    })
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

  setArchived: authed
    .route({
      description:
        "Sets or clears the video's archived flag and returns `{ archivedAt }`. Archiving isn't a content edit, so it leaves `editedAt` alone, and the video keeps its place in the list and its sync status. A video the server doesn't have gets `NOT_FOUND`.",
    })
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
    .route({
      description:
        "Deletes the video with its captions and bookmarks and returns the video.",
    })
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
