import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, sql } from "drizzle-orm";
import z from "zod";
import { authed } from "../auth.ts";
import {
  BOOKMARK_BATCH_SIZE,
  CAPTION_BATCH_SIZE,
  db,
  ISO_NOW,
  touchVideo,
} from "../db.ts";
import { bookmarks, captions, videos } from "../schema.ts";

export const videosRouter = authed.router({
  createVideo: authed
    .input(
      z.object({
        youtubeId: z.string(),
        title: z.string(),
        channelName: z.string().optional().default(""),
        channelId: z.string().optional().default(""),
        duration: z.number().int().optional().default(0),
        language1: z.string(),
        language2: z.string(),
        vssId1: z.string(),
        vssId2: z.string(),
      }),
    )
    .handler(async ({ input, context }) => {
      const [row] = await db
        .insert(videos)
        .values({ ...input, userId: context.userId, editedAt: ISO_NOW })
        .onConflictDoUpdate({
          target: [videos.userId, videos.youtubeId],
          set: {
            title: input.title,
            channelName: input.channelName,
            channelId: input.channelId,
            duration: input.duration,
            language1: input.language1,
            language2: input.language2,
            vssId1: input.vssId1,
            vssId2: input.vssId2,
            updatedAt: sql`datetime('now')`,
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
        .select({ id: videos.id })
        .from(videos)
        .where(
          and(eq(videos.id, input.videoId), eq(videos.userId, context.userId)),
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
        const result = await db.insert(captions).values(batch).returning();
        inserted += result.length;
      }
      return { inserted };
    }),

  listCaptions: authed
    .input(z.object({ videoId: z.number().int() }))
    .handler(async ({ input, context }) => {
      // Verify video belongs to user
      const video = await db
        .select({ id: videos.id })
        .from(videos)
        .where(
          and(eq(videos.id, input.videoId), eq(videos.userId, context.userId)),
        )
        .get();
      if (!video) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.videoId} not found`,
        });
      }
      return db
        .select()
        .from(captions)
        .where(eq(captions.videoId, input.videoId))
        .orderBy(captions.idx);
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
        .select({ id: videos.id })
        .from(videos)
        .where(and(eq(videos.id, videoId), eq(videos.userId, context.userId)))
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
        .update(captions)
        .set(updates)
        .where(and(eq(captions.videoId, videoId), eq(captions.idx, idx)))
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
      }),
    )
    .handler(async ({ input, context }) => {
      const where = eq(videos.userId, context.userId);
      const [total] = await db
        .select({ count: count() })
        .from(videos)
        .where(where);
      const items = await db
        .select()
        .from(videos)
        .where(where)
        .orderBy(desc(videos.createdAt))
        .limit(input.limit)
        .offset(input.offset);
      return { items, total: total.count };
    }),

  getVideo: authed
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input, context }) => {
      const video = await db
        .select()
        .from(videos)
        .where(and(eq(videos.id, input.id), eq(videos.userId, context.userId)))
        .get();
      if (!video) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.id} not found`,
        });
      }
      const [{ captionCount }] = await db
        .select({ captionCount: count() })
        .from(captions)
        .where(eq(captions.videoId, input.id));
      return { ...video, captionCount };
    }),

  importVideo: authed
    .input(
      z.object({
        video: z.object({
          youtubeId: z.string(),
          title: z.string(),
          channelName: z.string().optional().default(""),
          channelId: z.string().optional().default(""),
          duration: z.number().int().optional().default(0),
          language1: z.string(),
          language2: z.string(),
          vssId1: z.string(),
          vssId2: z.string(),
          // The pushing client's edit time. An import without one counts as
          // an edit made now.
          editedAt: z.string().optional(),
        }),
        captions: z.array(
          z.object({
            idx: z.number().int(),
            begin: z.number(),
            end: z.number(),
            text1: z.string().optional().default(""),
            text2: z.string().optional().default(""),
          }),
        ),
        bookmarks: z
          .array(
            z.object({
              // No default, unlike createBookmarks: a push replaces the
              // video's bookmarks, so a bookmark sent without its id would
              // get a new one on every push.
              id: z.string(),
              text: z.string(),
              translation: z.string().optional().default(""),
              captionIdx: z.number().int(),
              side: z.number().int().optional().default(0),
              offset: z.number().int().optional().default(0),
              context: z.string().optional().default(""),
              etymology: z.string().optional().default(""),
              notes: z.string().optional().default(""),
            }),
          )
          .optional()
          .default([]),
      }),
    )
    .handler(async ({ input, context }) => {
      // Upsert video
      const editedAt = input.video.editedAt ?? ISO_NOW;
      const [video] = await db
        .insert(videos)
        .values({ ...input.video, userId: context.userId, editedAt })
        .onConflictDoUpdate({
          target: [videos.userId, videos.youtubeId],
          set: {
            title: input.video.title,
            channelName: input.video.channelName,
            channelId: input.video.channelId,
            duration: input.video.duration,
            language1: input.video.language1,
            language2: input.video.language2,
            vssId1: input.video.vssId1,
            vssId2: input.video.vssId2,
            updatedAt: sql`datetime('now')`,
            editedAt,
          },
        })
        .returning();

      // A push carries the video's whole bookmark list, so replace it even
      // when the list is empty
      await db.delete(bookmarks).where(eq(bookmarks.videoId, video.id));

      // Most pushes only change bookmarks, so keep the caption rows when they
      // match. D1 bills every rewritten row and its index entries as writes.
      const storedCaptions = await db
        .select({
          id: captions.id,
          idx: captions.idx,
          begin: captions.begin,
          end: captions.end,
          text1: captions.text1,
          text2: captions.text2,
        })
        .from(captions)
        .where(eq(captions.videoId, video.id))
        .orderBy(captions.idx);
      let captionRows: { idx: number; id: number }[] = storedCaptions;
      if (!isSameCaptions(storedCaptions, input.captions)) {
        await db.delete(captions).where(eq(captions.videoId, video.id));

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
          const result = await db.insert(captions).values(batch).returning();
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
          await db.insert(bookmarks).values(batch);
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
    .handler(async ({ input, context }) => {
      const video = await db
        .select()
        .from(videos)
        .where(
          and(
            eq(videos.youtubeId, input.youtubeId),
            eq(videos.userId, context.userId),
          ),
        )
        .get();
      if (!video) {
        return null;
      }
      const videoCaptions = await db
        .select()
        .from(captions)
        .where(eq(captions.videoId, video.id))
        .orderBy(captions.idx);
      const videoBookmarks = await db
        .select()
        .from(bookmarks)
        .where(eq(bookmarks.videoId, video.id));
      return { video, captions: videoCaptions, bookmarks: videoBookmarks };
    }),

  getVideoEditedAt: authed
    .input(z.object({ youtubeId: z.string() }))
    .handler(async ({ input, context }) => {
      const video = await db
        .select({ editedAt: videos.editedAt })
        .from(videos)
        .where(
          and(
            eq(videos.youtubeId, input.youtubeId),
            eq(videos.userId, context.userId),
          ),
        )
        .get();
      return video ? { editedAt: video.editedAt } : null;
    }),

  deleteVideo: authed
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input, context }) => {
      const [row] = await db
        .delete(videos)
        .where(and(eq(videos.id, input.id), eq(videos.userId, context.userId)))
        .returning();
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Video ${input.id} not found`,
        });
      }
      return row;
    }),
});

type CaptionFields = Pick<
  typeof captions.$inferSelect,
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
