import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Grade } from "ts-fsrs";
import z from "zod";
import {
  type CardListItem,
  DAY_RANGE_SCHEMA,
  type StudyQueueState,
  TIMESTAMP_SCHEMA,
} from "../../lib/scheduling.ts";
import { authed } from "../lib/auth.ts";
import {
  CARD_BATCH_SIZE,
  db,
  ID_BATCH_SIZE,
  REVIEW_LOG_BATCH_SIZE,
} from "../lib/db.ts";
import {
  attachRatingIntervals,
  createScheduler,
  getStudyQueue,
  applyReviews,
  revertReview,
  scheduleReview,
  selectCardsSql,
} from "../lib/scheduling.ts";
import {
  bookmarksTable,
  cardsTable,
  decksTable,
  reviewLogsTable,
  videosTable,
} from "../lib/schema.ts";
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
            .insert(cardsTable)
            .values(rows.slice(i, i + CARD_BATCH_SIZE))
            .onConflictDoNothing({
              target: [cardsTable.deckId, cardsTable.bookmarkId],
            })
            .returning({
              id: cardsTable.id,
              bookmarkId: cardsTable.bookmarkId,
            });
          created.push(...result);
        }
        const createdIds = new Set(created.map((card) => card.bookmarkId));
        const skipped = bookmarkIds.filter((id) => !createdIds.has(id));
        return { created, skipped };
      },
    ),

  addReviews: authed
    .input(
      z.object({
        deckId: z.string(),
        // Reviews made earlier or elsewhere, such as in Anki, in any order
        reviews: z.array(
          z.object({
            cardId: z.string(),
            // Again, Hard, Good, and Easy
            rating: z.number().int().min(1).max(4),
            reviewedAt: TIMESTAMP_SCHEMA,
          }),
        ),
        // When the client's current day started, not the day of the reviews
        dayStart: TIMESTAMP_SCHEMA,
      }),
    )
    .handler(async ({ input, context }): Promise<void> => {
      const deck = await getOwnedDeck({
        deckId: input.deckId,
        userId: context.userId,
      });
      const reviewsByCard = Map.groupBy(
        input.reviews,
        (review) => review.cardId,
      );
      const cards = await getDeckCards({
        deckId: deck.id,
        cardIds: [...reviewsByCard.keys()],
      });
      const scheduler = createScheduler({ deck, dayStart: input.dayStart });
      const now = new Date().toISOString();
      const statementsSql: BatchItem<"sqlite">[] = [];
      const logRows: (typeof reviewLogsTable.$inferInsert)[] = [];
      for (const card of cards) {
        const reviews = reviewsByCard.get(card.id)!.map((review) => ({
          rating: review.rating as Grade,
          reviewedAt: review.reviewedAt,
        }));
        // Each review builds on the card's state from the ones before it, so
        // a review can't go before one the card already has. This also
        // rejects a retried call instead of saving its reviews twice.
        const earliest = Math.min(
          ...reviews.map((review) => review.reviewedAt.getTime()),
        );
        if (card.lastReview && earliest <= Date.parse(card.lastReview)) {
          throw new ORPCError("BAD_REQUEST", {
            message: `Card ${card.id} already has a review at or after ${new Date(earliest).toISOString()}`,
          });
        }
        const { card: next, logs } = applyReviews({
          scheduler,
          deck,
          card,
          reviews,
        });
        statementsSql.push(
          db
            .update(cardsTable)
            .set({ ...next, updatedAt: now })
            .where(eq(cardsTable.id, card.id)),
        );
        logRows.push(...logs);
      }
      for (let i = 0; i < logRows.length; i += REVIEW_LOG_BATCH_SIZE) {
        statementsSql.push(
          db
            .insert(reviewLogsTable)
            .values(logRows.slice(i, i + REVIEW_LOG_BATCH_SIZE)),
        );
      }
      // One batch is one transaction and counts as one query against the
      // Worker's limit, however many statements it has
      const [firstSql, ...restSql] = statementsSql;
      if (firstSql) {
        await db.batch([firstSql, ...restSql]);
      }
    }),

  listCards: authed
    .input(
      z.object({
        deckId: z.string(),
        limit: z.number().int().min(1).max(1000).optional().default(100),
      }),
    )
    .handler(async ({ input, context }): Promise<{ items: CardListItem[] }> => {
      await getOwnedDeck({ deckId: input.deckId, userId: context.userId });
      const items = await selectCardsSql({ userId: context.userId })
        .where(eq(cardsTable.deckId, input.deckId))
        .orderBy(cardsTable.createdAt, sql`${cardsTable}.rowid`)
        .limit(input.limit);
      return { items };
    }),

  getStudyQueue: authed
    .input(z.object({ deckId: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<StudyQueueState> => {
      const deck = await getOwnedDeck({
        deckId: input.deckId,
        userId: context.userId,
      });
      return getStudyQueue({ deck, dayRange: input.dayRange, now: new Date() });
    }),

  deleteCard: authed
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }): Promise<{ id: string }> => {
      const ownedSql = db
        .select({ id: decksTable.id })
        .from(decksTable)
        .where(eq(decksTable.userId, context.userId));
      // Review logs go with the card through ON DELETE CASCADE
      const [row] = await db
        .delete(cardsTable)
        .where(
          and(
            eq(cardsTable.id, input.id),
            inArray(cardsTable.deckId, ownedSql),
          ),
        )
        .returning({ id: cardsTable.id });
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Card ${input.id} not found`,
        });
      }
      return row;
    }),

  rateCard: authed
    .input(
      z.object({
        id: z.string(),
        // Again, Hard, Good, and Easy
        rating: z.number().int().min(1).max(4),
        dayRange: DAY_RANGE_SCHEMA,
      }),
    )
    .handler(async ({ input, context }): Promise<StudyQueueState> => {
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
          .update(cardsTable)
          .set({ ...update, updatedAt: now.toISOString() })
          .where(eq(cardsTable.id, input.id)),
        db.insert(reviewLogsTable).values(log),
      ]);
      return getStudyQueue({ deck, dayRange: input.dayRange, now });
    }),

  undoRating: authed
    .input(z.object({ id: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<StudyQueueState> => {
      const { card, deck } = await getOwnedCard({
        cardId: input.id,
        userId: context.userId,
      });
      const log = await db
        .select()
        .from(reviewLogsTable)
        .where(eq(reviewLogsTable.cardId, card.id))
        .orderBy(desc(reviewLogsTable.reviewedAt))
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
          .update(cardsTable)
          .set({ ...revertReview({ card, log }), updatedAt: now.toISOString() })
          .where(eq(cardsTable.id, card.id)),
        db.delete(reviewLogsTable).where(eq(reviewLogsTable.id, log.id)),
      ]);
      const { counts } = await getStudyQueue({
        deck,
        dayRange: input.dayRange,
        now,
      });
      // The queue could pick another card, such as a learning card that has
      // come due since
      const undoneCard = await selectCardsSql({ userId: context.userId })
        .where(eq(cardsTable.id, card.id))
        .get();
      return {
        card:
          undoneCard &&
          attachRatingIntervals({
            card: undoneCard,
            deck,
            dayStart: input.dayRange.start,
            now,
          }),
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
    .select({ card: cardsTable, deck: decksTable })
    .from(cardsTable)
    .innerJoin(decksTable, eq(cardsTable.deckId, decksTable.id))
    .where(and(eq(cardsTable.id, cardId), eq(decksTable.userId, userId)))
    .get();
  if (!row) {
    throw new ORPCError("NOT_FOUND", { message: `Card ${cardId} not found` });
  }
  return row;
}

/** Get the deck's cards with `cardIds`, throwing if any isn't in the deck */
async function getDeckCards({
  deckId,
  cardIds,
}: {
  deckId: string;
  cardIds: string[];
}) {
  const cards = [];
  for (let i = 0; i < cardIds.length; i += ID_BATCH_SIZE) {
    const rows = await db
      .select()
      .from(cardsTable)
      .where(
        and(
          eq(cardsTable.deckId, deckId),
          inArray(cardsTable.id, cardIds.slice(i, i + ID_BATCH_SIZE)),
        ),
      );
    cards.push(...rows);
  }
  const found = new Set(cards.map((card) => card.id));
  const missing = cardIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new ORPCError("NOT_FOUND", {
      message: `Cards not found: ${missing.join(", ")}`,
    });
  }
  return cards;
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
      .select({ id: bookmarksTable.id })
      .from(bookmarksTable)
      .innerJoin(videosTable, eq(bookmarksTable.videoId, videosTable.id))
      .where(
        and(
          inArray(bookmarksTable.id, bookmarkIds.slice(i, i + ID_BATCH_SIZE)),
          eq(videosTable.userId, userId),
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
