import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { type Grade, State } from "ts-fsrs";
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
import { slicePage } from "../lib/paging.ts";
import {
  attachRatingIntervals,
  createScheduler,
  drawNewCardPosition,
  getNewCardPositionCursor,
  getStudyQueue,
  replayReviews,
  revertReview,
  scheduleReview,
  selectCardsWithSortKeySql,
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
    .route({
      description:
        "Creates a new card for each bookmark. Returns the `created` cards and the bookmark ids it `skipped` because they already have a card in the deck. Every bookmark must be on the server.",
    })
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
        const cursor = await getNewCardPositionCursor({ deckId: input.deckId });
        const rows = bookmarkIds.map((bookmarkId) => ({
          id: crypto.randomUUID(),
          deckId: input.deckId,
          bookmarkId,
          due: now,
          position: drawNewCardPosition({ cursor }),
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

  importCards: authed
    .route({
      description:
        "Creates cards with a review history from elsewhere, such as Anki. Each `rating` is 1 to 4 for Again, Hard, Good, and Easy, and `reviewedAt` is an ISO timestamp. `dayStart` is an ISO timestamp of when the user's current day started, such as `2026-01-14T19:00:00.000Z` for 04:00 on January 15 in Seoul, and the days between reviews count from it. Each item's reviews replay in time order with the deck's options, so the card ends up with the state and due date the app would have given it, and each review goes into the card's history. An item with no reviews becomes a new card, and with the `\"added\"` order, new cards come up in the order of `items`. Bookmarks and the result work as in `cards/createCards`. The import is saved all at once or not at all, and a few hundred cards with a thousand reviews fit in one call.",
    })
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
        const cursor = await getNewCardPositionCursor({ deckId: deck.id });
        const cardRows: (typeof cardsTable.$inferInsert)[] = [];
        const logRows: (typeof reviewLogsTable.$inferInsert)[] = [];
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
            // A reviewed card sits at the cursor rather than above it, since
            // raising the cursor past the remaining new cards would put every
            // card created later behind them
            position:
              card.state === State.New
                ? drawNewCardPosition({ cursor })
                : cursor,
          });
          logRows.push(...logs);
        }
        // One batch is one transaction and counts as one query against the
        // Worker's limit, however many statements the chunks make
        const statementsSql: BatchItem<"sqlite">[] = [];
        for (let i = 0; i < cardRows.length; i += CARD_BATCH_SIZE) {
          statementsSql.push(
            db
              .insert(cardsTable)
              .values(cardRows.slice(i, i + CARD_BATCH_SIZE)),
          );
        }
        for (let i = 0; i < logRows.length; i += REVIEW_LOG_BATCH_SIZE) {
          statementsSql.push(
            db
              .insert(reviewLogsTable)
              .values(logRows.slice(i, i + REVIEW_LOG_BATCH_SIZE)),
          );
        }
        const [firstSql, ...restSql] = statementsSql;
        if (firstSql) {
          await db.batch([firstSql, ...restSql]);
        }
        const created = cardRows.map((row) => ({
          id: row.id,
          bookmarkId: row.bookmarkId,
        }));
        return { created, skipped };
      },
    ),

  listCards: authed
    .route({
      description:
        "Returns `{ items, nextCursor? }` with the deck's cards, oldest first, with their scheduling state, the `bookmarkId`, `videoId`, and `youtubeId` they point at, and `createdAt`, the ISO timestamp of when the card was created. Cards whose bookmark is gone, such as after a push that dropped it, aren't listed. `limit` is at most 1000.",
    })
    .input(
      z.object({
        deckId: z.string(),
        cursor: z
          .object({ createdAt: z.string(), rowid: z.number().int() })
          .optional(),
        limit: z.number().int().min(1).max(1000).optional().default(100),
      }),
    )
    .handler(
      async ({
        input,
        context,
      }): Promise<{
        items: CardListItem[];
        nextCursor?: { createdAt: string; rowid: number };
      }> => {
        await getOwnedDeck({ deckId: input.deckId, userId: context.userId });
        const cardRows = await selectCardsWithSortKeySql({
          userId: context.userId,
        })
          .where(
            and(
              eq(cardsTable.deckId, input.deckId),
              input.cursor &&
                sql`(${cardsTable.createdAt}, ${cardsTable}.rowid) > (${input.cursor.createdAt}, ${input.cursor.rowid})`,
            ),
          )
          .orderBy(cardsTable.createdAt, sql`${cardsTable}.rowid`)
          .limit(input.limit + 1);
        const { rows, nextCursor } = slicePage({
          rows: cardRows,
          limit: input.limit,
          getCursor: (card) => ({
            createdAt: card.createdAt,
            rowid: card.rowid,
          }),
        });
        const items = rows.map(({ rowid, ...card }) => card);
        return { items, nextCursor };
      },
    ),

  getStudyQueue: authed
    .route({
      description:
        "Returns the deck's queue for `dayRange`: the next `card` to study, if any, with the time until it comes back after each rating, the `counts` of cards left, and `upcomingLearning`, the learning cards due later today. `dayRange` is the same as in `decks/listDecks`.",
    })
    .input(z.object({ deckId: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<StudyQueueState> => {
      const deck = await getOwnedDeck({
        deckId: input.deckId,
        userId: context.userId,
      });
      return getStudyQueue({ deck, dayRange: input.dayRange, now: new Date() });
    }),

  deleteCard: authed
    .route({
      description:
        "Deletes the card with its review history and returns `{ id }`.",
    })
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
    .route({
      description:
        "Reviews the card with a `rating` from 1 to 4 for Again, Hard, Good, and Easy, saves the review to its history, and returns the queue as `cards/getStudyQueue` does.",
    })
    .input(
      z.object({
        id: z.string(),
        // Again, Hard, Good, and Easy
        rating: z.number().int().min(1).max(4),
        // Time on the front and the back, which only the study page measures
        frontMs: z.number().int().min(0).optional(),
        backMs: z.number().int().min(0).optional(),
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
        db
          .insert(reviewLogsTable)
          .values({ ...log, frontMs: input.frontMs, backMs: input.backMs }),
      ]);
      return getStudyQueue({ deck, dayRange: input.dayRange, now });
    }),

  setCardSchedule: authed
    .route({
      description:
        "Puts the card in a `state`, 1 to 3 for Learning, Review, and Relearning, and a `due` time directly, without a review or a log, such as for tests that need a card that reviews would take days to reach.",
    })
    .input(
      z.object({
        id: z.string(),
        // Learning, Review, and Relearning
        state: z.number().int().min(1).max(3),
        due: TIMESTAMP_SCHEMA,
      }),
    )
    .handler(async ({ input, context }): Promise<void> => {
      await getOwnedCard({ cardId: input.id, userId: context.userId });
      await db
        .update(cardsTable)
        .set({
          state: input.state as State,
          due: input.due.toISOString(),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(cardsTable.id, input.id));
    }),

  undoRating: authed
    .route({
      description:
        "Reverts the card's last review, removes it from the history, and returns the queue as `cards/getStudyQueue` does, with this card as `card`. A card with no reviews gets `NOT_FOUND`.",
    })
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
      const { counts, upcomingLearning } = await getStudyQueue({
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
        upcomingLearning,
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
      .select({ bookmarkId: cardsTable.bookmarkId })
      .from(cardsTable)
      .where(
        and(
          eq(cardsTable.deckId, deckId),
          inArray(
            cardsTable.bookmarkId,
            bookmarkIds.slice(i, i + ID_BATCH_SIZE),
          ),
        ),
      );
    for (const row of rows) {
      found.add(row.bookmarkId);
    }
  }
  return found;
}
