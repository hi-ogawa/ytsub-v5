import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Grade } from "ts-fsrs";
import z from "zod";
import {
  type CardListItem,
  DAY_RANGE_SCHEMA,
  type QueueResponse,
  TIMESTAMP_SCHEMA,
} from "../../lib/scheduling.ts";
import { authed } from "../auth.ts";
import {
  CARD_BATCH_SIZE,
  db,
  ID_BATCH_SIZE,
  REVIEW_LOG_BATCH_SIZE,
} from "../db.ts";
import {
  createScheduler,
  getQueue,
  previewIntervals,
  replayReviews,
  revertReview,
  scheduleReview,
  selectCards,
} from "../scheduling.ts";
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

  importCards: authed
    .input(
      z.object({
        deckId: z.string(),
        items: z.array(
          z.object({
            bookmarkId: z.string(),
            // Reviews made elsewhere, such as in Anki, in any order
            reviews: z.array(
              z.object({
                // Again, Hard, Good, and Easy
                rating: z.number().int().min(1).max(4),
                reviewedAt: TIMESTAMP_SCHEMA,
              }),
            ),
          }),
        ),
        // When the client's current day started, not the day of the reviews
        dayStart: TIMESTAMP_SCHEMA,
      }),
    )
    .handler(
      async ({
        input,
        context,
      }): Promise<{
        created: { id: string; bookmarkId: string }[];
        /** Bookmarks that already have a card in the deck */
        skipped: string[];
      }> => {
        const deck = await getOwnedDeck({
          deckId: input.deckId,
          userId: context.userId,
        });
        const bookmarkIds = [
          ...new Set(input.items.map((item) => item.bookmarkId)),
        ];
        await assertBookmarksOwner({ bookmarkIds, userId: context.userId });
        const carded = await findCardedBookmarks({
          deckId: deck.id,
          bookmarkIds,
        });
        const scheduler = createScheduler({
          deck,
          dayStart: input.dayStart,
        });
        const now = new Date();
        const cardRows: (typeof cards.$inferInsert)[] = [];
        const logRows: (typeof reviewLogs.$inferInsert)[] = [];
        const skipped: string[] = [];
        for (const item of input.items) {
          if (carded.has(item.bookmarkId)) {
            skipped.push(item.bookmarkId);
            continue;
          }
          carded.add(item.bookmarkId);
          const { card, logs } = replayReviews({
            scheduler,
            deck,
            cardId: crypto.randomUUID(),
            reviews: item.reviews.map((review) => ({
              rating: review.rating as Grade,
              reviewedAt: review.reviewedAt,
            })),
            now,
          });
          // New cards are inserted in input order, which the queue keeps
          cardRows.push({
            ...card,
            deckId: deck.id,
            bookmarkId: item.bookmarkId,
          });
          logRows.push(...logs);
        }
        // One batch is one transaction and counts as one query against the
        // Worker's limit, however many statements the chunks make
        const statements: BatchItem<"sqlite">[] = [];
        for (let i = 0; i < cardRows.length; i += CARD_BATCH_SIZE) {
          statements.push(
            db.insert(cards).values(cardRows.slice(i, i + CARD_BATCH_SIZE)),
          );
        }
        for (let i = 0; i < logRows.length; i += REVIEW_LOG_BATCH_SIZE) {
          statements.push(
            db
              .insert(reviewLogs)
              .values(logRows.slice(i, i + REVIEW_LOG_BATCH_SIZE)),
          );
        }
        const [first, ...rest] = statements;
        if (first) {
          await db.batch([first, ...rest]);
        }
        const created = cardRows.map((row) => ({
          id: row.id,
          bookmarkId: row.bookmarkId,
        }));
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
      const { card, deck } = await getOwnedCard({
        cardId: input.id,
        userId: context.userId,
      });
      const now = new Date();
      const { update, log } = scheduleReview({
        scheduler: createScheduler({
          deck,
          dayStart: input.dayRange.start,
        }),
        deck,
        card,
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
      return getQueue({ deck, dayRange: input.dayRange, now });
    }),

  undoReview: authed
    .input(z.object({ id: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<QueueResponse> => {
      const { card, deck } = await getOwnedCard({
        cardId: input.id,
        userId: context.userId,
      });
      const log = await db
        .select()
        .from(reviewLogs)
        .where(eq(reviewLogs.cardId, card.id))
        .orderBy(desc(reviewLogs.reviewedAt))
        .limit(1)
        .get();
      if (!log) {
        throw new ORPCError("NOT_FOUND", {
          message: `Card ${card.id} has no review to undo`,
        });
      }
      const now = new Date();
      await db.batch([
        db
          .update(cards)
          .set({ ...revertReview({ card, log }), updatedAt: now.toISOString() })
          .where(eq(cards.id, card.id)),
        db.delete(reviewLogs).where(eq(reviewLogs.id, log.id)),
      ]);
      const { counts } = await getQueue({
        deck,
        dayRange: input.dayRange,
        now,
      });
      // The queue could pick another card, such as a learning card that has
      // come due since
      const undoneCard = await selectCards({ userId: context.userId })
        .where(eq(cards.id, card.id))
        .get();
      return {
        card: undoneCard && {
          ...undoneCard,
          intervals: previewIntervals({
            scheduler: createScheduler({
              deck,
              dayStart: input.dayRange.start,
            }),
            deck,
            card: undoneCard,
            now,
          }),
        },
        counts,
      };
    }),
});

/** Get a card with its deck, verifying the deck belongs to the user */
async function getOwnedCard({
  cardId,
  userId,
}: {
  cardId: string;
  userId: number;
}) {
  const row = await db
    .select({ card: cards, deck: decks })
    .from(cards)
    .innerJoin(decks, eq(cards.deckId, decks.id))
    .where(and(eq(cards.id, cardId), eq(decks.userId, userId)))
    .get();
  if (!row) {
    throw new ORPCError("NOT_FOUND", { message: `Card ${cardId} not found` });
  }
  return row;
}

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

/** The bookmarks among `bookmarkIds` that already have a card in the deck */
async function findCardedBookmarks({
  deckId,
  bookmarkIds,
}: {
  deckId: string;
  bookmarkIds: string[];
}) {
  const found = new Set<string>();
  for (let i = 0; i < bookmarkIds.length; i += ID_BATCH_SIZE) {
    const rows = await db
      .select({ bookmarkId: cards.bookmarkId })
      .from(cards)
      .where(
        and(
          eq(cards.deckId, deckId),
          inArray(cards.bookmarkId, bookmarkIds.slice(i, i + ID_BATCH_SIZE)),
        ),
      );
    for (const row of rows) {
      found.add(row.bookmarkId);
    }
  }
  return found;
}
