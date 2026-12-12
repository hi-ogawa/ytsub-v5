import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, sql } from "drizzle-orm";
import z from "zod";
import { authed } from "../lib/auth.ts";
import { BOOKMARK_BATCH_SIZE, db } from "../lib/db.ts";
import { bookmarksTable, captionsTable, videosTable } from "../lib/schema.ts";
import { touchVideo } from "./videos.ts";

export const bookmarksRouter = authed.router({
  createBookmarks: authed
    .route({
      description:
        "Adds bookmarks and returns `{ inserted }`. An entry without an `id` gets a new one. Unlike `bookmarks/updateBookmark`, it doesn't check `text` against `offset`.",
    })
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
        const result = await db
          .insert(bookmarksTable)
          .values(batch)
          .returning();
        inserted += result.length;
      }
      for (const videoId of videoIds) {
        await touchVideo(videoId);
      }
      return { inserted };
    }),

  listBookmarks: authed
    .route({
      description:
        "Returns `{ items, total }` with the user's bookmarks, or one video's, newest first.",
    })
    .input(
      z.object({
        videoId: z.number().int().optional(),
        limit: z.number().int().optional().default(20),
        offset: z.number().int().optional().default(0),
      }),
    )
    .handler(async ({ input, context }) => {
      const conditionsSql = [];
      // Always scope to user's videos
      conditionsSql.push(eq(videosTable.userId, context.userId));
      if (input.videoId !== undefined) {
        conditionsSql.push(eq(bookmarksTable.videoId, input.videoId));
      }
      const whereSql = and(...conditionsSql);
      const [total] = await db
        .select({ count: count() })
        .from(bookmarksTable)
        .innerJoin(videosTable, eq(bookmarksTable.videoId, videosTable.id))
        .where(whereSql);
      const items = await db
        .select({
          id: bookmarksTable.id,
          videoId: bookmarksTable.videoId,
          captionId: bookmarksTable.captionId,
          text: bookmarksTable.text,
          side: bookmarksTable.side,
          offset: bookmarksTable.offset,
          translation: bookmarksTable.translation,
          context: bookmarksTable.context,
          timestamp: bookmarksTable.timestamp,
          etymology: bookmarksTable.etymology,
          notes: bookmarksTable.notes,
          createdAt: bookmarksTable.createdAt,
        })
        .from(bookmarksTable)
        .innerJoin(videosTable, eq(bookmarksTable.videoId, videosTable.id))
        .where(whereSql)
        .orderBy(desc(bookmarksTable.createdAt))
        .limit(input.limit)
        .offset(input.offset);
      return { items, total: total.count };
    }),

  updateBookmark: authed
    .route({
      description:
        "Changes the given fields and returns the bookmark. A `text` that isn't at `offset` in the row's `text1`, or `text2` for a side 1 bookmark, gets `BAD_REQUEST`, and so does a `text` or `offset` change on a bookmark whose `captionId` is null because its row was deleted.",
    })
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
          side: bookmarksTable.side,
          text: bookmarksTable.text,
          offset: bookmarksTable.offset,
          text1: captionsTable.text1,
          text2: captionsTable.text2,
        })
        .from(bookmarksTable)
        .innerJoin(videosTable, eq(bookmarksTable.videoId, videosTable.id))
        .leftJoin(captionsTable, eq(bookmarksTable.captionId, captionsTable.id))
        .where(
          and(
            eq(bookmarksTable.id, id),
            eq(videosTable.userId, context.userId),
          ),
        )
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
        .update(bookmarksTable)
        .set(updates)
        .where(eq(bookmarksTable.id, id))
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
    .route({ description: "Deletes the bookmark and returns it." })
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }) => {
      await assertBookmarkOwner({
        bookmarkId: input.id,
        userId: context.userId,
      });
      const [row] = await db
        .delete(bookmarksTable)
        .where(eq(bookmarksTable.id, input.id))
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

/** Verify video belongs to the authenticated user */
async function assertVideoOwner({
  videoId,
  userId,
}: {
  videoId: number;
  userId: number;
}) {
  const video = await db
    .select({ id: videosTable.id })
    .from(videosTable)
    .where(and(eq(videosTable.id, videoId), eq(videosTable.userId, userId)))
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
    .select({ id: bookmarksTable.id })
    .from(bookmarksTable)
    .innerJoin(videosTable, eq(bookmarksTable.videoId, videosTable.id))
    .where(
      and(eq(bookmarksTable.id, bookmarkId), eq(videosTable.userId, userId)),
    )
    .get();
  if (!row) {
    throw new ORPCError("NOT_FOUND", {
      message: `Bookmark ${bookmarkId} not found`,
    });
  }
}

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
