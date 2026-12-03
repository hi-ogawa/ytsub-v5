import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Grade } from "ts-fsrs";
import z from "zod";
import {
  type CardListItem,
  DAY_RANGE_SCHEMA,
  type QueueResponse,
} from "../../lib/scheduling.ts";
import { authed } from "../auth.ts";
import { CARD_BATCH_SIZE, db, ID_BATCH_SIZE } from "../db.ts";
import { getQueue, scheduleReview, selectCards } from "../scheduling.ts";
import { bookmarks, cards, decks, reviewLogs, videos } from "../schema.ts";
import { getOwnedDeck } from "./decks.ts";

export const cardsRouter = authed.router({
  createCards: authed
    .input(z.object({ deckId: z.string(), bookmarkIds: z.array(z.string()) }))
    .handler(
      async ({
        input,
        context,
      }): Promise<{
        created: { id: string; bookmarkId: string }[];
        /** Bookmarks that already have a card in the deck */
        skipped: string[];
      }> => {
        await getOwnedDeck({ deckId: input.deckId, userId: context.userId });
        const bookmarkIds = [...new Set(input.bookmarkIds)];
        await assertBookmarksOwner({ bookmarkIds, userId: context.userId });
        const now = new Date().toISOString();
        const rows = bookmarkIds.map((bookmarkId) => ({
          id: crypto.randomUUID(),
          deckId: input.deckId,
          bookmarkId,
          due: now,
        }));
        const created = [];
        for (let i = 0; i < rows.length; i += CARD_BATCH_SIZE) {
          const result = await db
            .insert(cards)
            .values(rows.slice(i, i + CARD_BATCH_SIZE))
            .onConflictDoNothing({ target: [cards.deckId, cards.bookmarkId] })
            .returning({ id: cards.id, bookmarkId: cards.bookmarkId });
          created.push(...result);
        }
        const createdIds = new Set(created.map((card) => card.bookmarkId));
        const skipped = bookmarkIds.filter((id) => !createdIds.has(id));
        return { created, skipped };
      },
    ),

  listCards: authed
    .input(
      z.object({
        deckId: z.string(),
        limit: z.number().int().min(1).max(1000).optional().default(100),
      }),
    )
    .handler(async ({ input, context }): Promise<{ items: CardListItem[] }> => {
      await getOwnedDeck({ deckId: input.deckId, userId: context.userId });
      const items = await selectCards({ userId: context.userId })
        .where(eq(cards.deckId, input.deckId))
        .orderBy(cards.createdAt, sql`${cards}.rowid`)
        .limit(input.limit);
      return { items };
    }),

  getQueue: authed
    .input(z.object({ deckId: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<QueueResponse> => {
      const deck = await getOwnedDeck({
        deckId: input.deckId,
        userId: context.userId,
      });
      return getQueue({ deck, dayRange: input.dayRange, now: new Date() });
    }),

  deleteCard: authed
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }): Promise<{ id: string }> => {
      const owned = db
        .select({ id: decks.id })
        .from(decks)
        .where(eq(decks.userId, context.userId));
      // Review logs go with the card through ON DELETE CASCADE
      const [row] = await db
        .delete(cards)
        .where(and(eq(cards.id, input.id), inArray(cards.deckId, owned)))
        .returning({ id: cards.id });
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Card ${input.id} not found`,
        });
      }
      return row;
    }),

  reviewCard: authed
    .input(
      z.object({
        id: z.string(),
        // Again, Hard, Good, and Easy
        rating: z.number().int().min(1).max(4),
        dayRange: DAY_RANGE_SCHEMA,
      }),
    )
    .handler(async ({ input, context }): Promise<QueueResponse> => {
      const row = await db
        .select({ card: cards, deck: decks })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(eq(cards.id, input.id), eq(decks.userId, context.userId)))
        .get();
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Card ${input.id} not found`,
        });
      }
      const now = new Date();
      const { update, log } = await scheduleReview({
        deck: row.deck,
        card: row.card,
        rating: input.rating as Grade,
        now,
      });
      await db.batch([
        db
          .update(cards)
          .set({ ...update, updatedAt: now.toISOString() })
          .where(eq(cards.id, input.id)),
        db.insert(reviewLogs).values(log),
      ]);
      return getQueue({ deck: row.deck, dayRange: input.dayRange, now });
    }),
});

/** Verify every bookmark belongs to the user (via its video) */
async function assertBookmarksOwner({
  bookmarkIds,
  userId,
}: {
  bookmarkIds: string[];
  userId: number;
}) {
  const found = new Set<string>();
  for (let i = 0; i < bookmarkIds.length; i += ID_BATCH_SIZE) {
    const rows = await db
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .innerJoin(videos, eq(bookmarks.videoId, videos.id))
      .where(
        and(
          inArray(bookmarks.id, bookmarkIds.slice(i, i + ID_BATCH_SIZE)),
          eq(videos.userId, userId),
        ),
      );
    for (const row of rows) {
      found.add(row.id);
    }
  }
  const missing = bookmarkIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new ORPCError("NOT_FOUND", {
      message: `Bookmarks not found: ${missing.join(", ")}`,
    });
  }
}
