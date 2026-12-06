import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, sql } from "drizzle-orm";
import z from "zod";
import { BOOKMARK_BATCH_SIZE, db } from "../lib/db.ts";
import { authed } from "../lib/procedures.ts";
import { bookmarks, captions, videos } from "../lib/schema.ts";
import { touchVideo } from "../lib/videos.ts";

/** Verify video belongs to the authenticated user */
async function assertVideoOwner({
  videoId,
  userId,
}: {
  videoId: number;
  userId: number;
}) {
  const video = await db
    .select({ id: videos.id })
    .from(videos)
    .where(and(eq(videos.id, videoId), eq(videos.userId, userId)))
    .get();
  if (!video) {
    throw new ORPCError("NOT_FOUND", { message: `Video ${videoId} not found` });
  }
}

/** Verify bookmark belongs to user (via its video) */
async function assertBookmarkOwner({
  bookmarkId,
  userId,
}: {
  bookmarkId: string;
  userId: number;
}) {
  const row = await db
    .select({ id: bookmarks.id })
    .from(bookmarks)
    .innerJoin(videos, eq(bookmarks.videoId, videos.id))
    .where(and(eq(bookmarks.id, bookmarkId), eq(videos.userId, userId)))
    .get();
  if (!row) {
    throw new ORPCError("NOT_FOUND", {
      message: `Bookmark ${bookmarkId} not found`,
    });
  }
}

export const bookmarksRouter = authed.router({
  createBookmarks: authed
    .input(
      z.object({
        bookmarks: z.array(
          z.object({
            id: z.string().default(() => crypto.randomUUID()),
            videoId: z.number().int(),
            captionId: z.number().int().optional(),
            text: z.string(),
            side: z.number().int().optional().default(0),
            offset: z.number().int().optional().default(0),
            translation: z.string().optional().default(""),
            context: z.string().optional().default(""),
            timestamp: z.number().optional().default(0),
            etymology: z.string().optional().default(""),
            notes: z.string().optional().default(""),
          }),
        ),
      }),
    )
    .handler(async ({ input, context }) => {
      if (input.bookmarks.length === 0) {
        return { inserted: 0 };
      }
      // Verify all referenced videos belong to user
      const videoIds = [...new Set(input.bookmarks.map((b) => b.videoId))];
      for (const videoId of videoIds) {
        await assertVideoOwner({ videoId, userId: context.userId });
      }
      const rows = input.bookmarks.map((b) => ({
        id: b.id,
        videoId: sql.raw(`${b.videoId}`),
        captionId:
          b.captionId !== undefined ? sql.raw(`${b.captionId}`) : undefined,
        text: b.text,
        side: sql.raw(`${b.side}`),
        offset: sql.raw(`${b.offset}`),
        translation: b.translation,
        context: b.context,
        timestamp: sql.raw(`${b.timestamp}`),
        etymology: b.etymology,
        notes: b.notes,
      }));
      let inserted = 0;
      for (let i = 0; i < rows.length; i += BOOKMARK_BATCH_SIZE) {
        const batch = rows.slice(i, i + BOOKMARK_BATCH_SIZE);
        const result = await db.insert(bookmarks).values(batch).returning();
        inserted += result.length;
      }
      for (const videoId of videoIds) {
        await touchVideo(videoId);
      }
      return { inserted };
    }),

  listBookmarks: authed
    .input(
      z.object({
        videoId: z.number().int().optional(),
        limit: z.number().int().optional().default(20),
        offset: z.number().int().optional().default(0),
      }),
    )
    .handler(async ({ input, context }) => {
      const conditions = [];
      // Always scope to user's videos
      conditions.push(eq(videos.userId, context.userId));
      if (input.videoId !== undefined) {
        conditions.push(eq(bookmarks.videoId, input.videoId));
      }
      const where = and(...conditions);
      const [total] = await db
        .select({ count: count() })
        .from(bookmarks)
        .innerJoin(videos, eq(bookmarks.videoId, videos.id))
        .where(where);
      const items = await db
        .select({
          id: bookmarks.id,
          videoId: bookmarks.videoId,
          captionId: bookmarks.captionId,
          text: bookmarks.text,
          side: bookmarks.side,
          offset: bookmarks.offset,
          translation: bookmarks.translation,
          context: bookmarks.context,
          timestamp: bookmarks.timestamp,
          etymology: bookmarks.etymology,
          notes: bookmarks.notes,
          createdAt: bookmarks.createdAt,
        })
        .from(bookmarks)
        .innerJoin(videos, eq(bookmarks.videoId, videos.id))
        .where(where)
        .orderBy(desc(bookmarks.createdAt))
        .limit(input.limit)
        .offset(input.offset);
      return { items, total: total.count };
    }),

  updateBookmark: authed
    .input(
      z.object({
        id: z.string(),
        text: z.string().optional(),
        offset: z.number().int().optional(),
        context: z.string().optional(),
        translation: z.string().optional(),
        etymology: z.string().optional(),
        notes: z.string().optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      const { id, ...updates } = input;
      const current = await db
        .select({
          side: bookmarks.side,
          text: bookmarks.text,
          offset: bookmarks.offset,
          text1: captions.text1,
          text2: captions.text2,
        })
        .from(bookmarks)
        .innerJoin(videos, eq(bookmarks.videoId, videos.id))
        .leftJoin(captions, eq(bookmarks.captionId, captions.id))
        .where(and(eq(bookmarks.id, id), eq(videos.userId, context.userId)))
        .get();
      if (!current) {
        throw new ORPCError("NOT_FOUND", {
          message: `Bookmark ${id} not found`,
        });
      }
      if (Object.values(updates).every((v) => v === undefined)) {
        throw new ORPCError("BAD_REQUEST", { message: "No fields to update" });
      }
      if (updates.text !== undefined || updates.offset !== undefined) {
        assertTextAtOffset({
          rowText: current.side === 1 ? current.text2 : current.text1,
          text: updates.text ?? current.text,
          offset: updates.offset ?? current.offset,
        });
      }
      const [row] = await db
        .update(bookmarks)
        .set(updates)
        .where(eq(bookmarks.id, id))
        .returning();
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Bookmark ${id} not found`,
        });
      }
      await touchVideo(row.videoId);
      return row;
    }),

  deleteBookmark: authed
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }) => {
      await assertBookmarkOwner({
        bookmarkId: input.id,
        userId: context.userId,
      });
      const [row] = await db
        .delete(bookmarks)
        .where(eq(bookmarks.id, input.id))
        .returning();
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Bookmark ${input.id} not found`,
        });
      }
      await touchVideo(row.videoId);
      return row;
    }),
});

/** Reject a bookmark text that doesn't sit at its offset in its caption row */
function assertTextAtOffset({
  rowText,
  text,
  offset,
}: {
  rowText: string | null;
  text: string;
  offset: number;
}) {
  if (rowText === null) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Bookmark has no caption to check its text against",
    });
  }
  if (rowText.slice(offset, offset + text.length) !== text) {
    throw new ORPCError("BAD_REQUEST", {
      message: `"${text}" not at offset ${offset} in caption: "${rowText}"`,
    });
  }
}
