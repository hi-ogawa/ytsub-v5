import { ORPCError } from "@orpc/server";
import {
  and,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  isNull,
  sql,
} from "drizzle-orm";
import type { SelectResultFields } from "drizzle-orm/query-builders/select.types";
import type { StepUnit } from "ts-fsrs";
import z from "zod";
import {
  DAY_RANGE_SCHEMA,
  type DeckDetails,
  type DeckStats,
  type DeckSummary,
  REVIEW_CARD_ORDERS,
  NEW_CARD_ORDERS,
  TIMESTAMP_SCHEMA,
} from "../../lib/scheduling.ts";
import { authed } from "../lib/auth.ts";
import { db } from "../lib/db.ts";
import { getDeckStats } from "../lib/deck-stats.ts";
import { slicePage } from "../lib/paging.ts";
import { getStudyQueue } from "../lib/scheduling.ts";
import {
  bookmarksTable,
  cardsTable,
  decksTable,
  ISO_NOW,
  reviewLogsTable,
  videosTable,
} from "../lib/schema.ts";

/** A learning step as ts-fsrs takes it, such as `1m`, `10m`, or `1d` */
const STEP_SCHEMA = z
  .string()
  .regex(/^\d+(\.\d+)?[mhd]$/)
  .transform((step) => step as StepUnit);

const DECK_OPTIONS_SCHEMA = z.object({
  newPerDay: z.number().int().min(0),
  reviewsPerDay: z.number().int().min(0),
  learningSteps: z.array(STEP_SCHEMA),
  relearningSteps: z.array(STEP_SCHEMA),
  // Anki's allowed range
  desiredRetention: z.number().min(0.7).max(0.99),
  reviewCardOrder: z.enum(REVIEW_CARD_ORDERS),
  newCardOrder: z.enum(NEW_CARD_ORDERS),
});

/** Every column of a review log but its deck, which the caller already knows */
const { deckId: _deckId, ...REVIEW_LOG_COLUMNS } =
  getTableColumns(reviewLogsTable);

/**
 * A review with the card's scheduling state before it, as ts-fsrs's review log
 * holds it, and the `*After` fields the review left
 */
type ReviewLogItem = SelectResultFields<typeof REVIEW_LOG_COLUMNS>;

export const decksRouter = authed.router({
  createDeck: authed
    .route({
      description:
        "Creates a deck with the default options and returns `{ id, name }`.",
    })
    .input(z.object({ name: z.string().min(1) }))
    .handler(
      async ({ input, context }): Promise<{ id: string; name: string }> => {
        const [row] = await db
          .insert(decksTable)
          .values({
            id: crypto.randomUUID(),
            name: input.name,
            userId: context.userId,
          })
          .returning({ id: decksTable.id, name: decksTable.name });
        return row;
      },
    ),

  listDecks: authed
    .route({
      description:
        'Returns `{ items }` with each deck\'s `id`, `name`, and `counts` of new, learning, and review cards left for `dayRange`. `dayRange` is a pair of ISO timestamps that covers the user\'s today, from 04:00 to 04:00 the next day in their time zone, such as `{ "start": "2026-01-14T19:00:00.000Z", "end": "2026-01-15T19:00:00.000Z" }` for January 15 in Seoul.',
    })
    .input(z.object({ dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<{ items: DeckSummary[] }> => {
      const rows = await db
        .select()
        .from(decksTable)
        .where(eq(decksTable.userId, context.userId))
        .orderBy(decksTable.createdAt);
      const now = new Date();
      const items = [];
      // TODO: This is N+1, with two sequential D1 queries per deck. Batch the
      // counts across decks once users have more than a few.
      for (const deck of rows) {
        const { counts } = await getStudyQueue({
          deck,
          dayRange: input.dayRange,
          now,
        });
        items.push({ id: deck.id, name: deck.name, counts });
      }
      return { items };
    }),

  getDeck: authed
    .route({
      description:
        "Returns the deck's `id`, `name`, `options`, and `counts`, where `dayRange` and `counts` are the same as in `decks/listDecks`.",
    })
    .input(z.object({ id: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<DeckDetails> => {
      const deck = await getOwnedDeck({
        deckId: input.id,
        userId: context.userId,
      });
      const { counts } = await getStudyQueue({
        deck,
        dayRange: input.dayRange,
        now: new Date(),
      });
      return {
        id: deck.id,
        name: deck.name,
        counts,
        options: {
          newPerDay: deck.newPerDay,
          reviewsPerDay: deck.reviewsPerDay,
          learningSteps: deck.learningSteps,
          relearningSteps: deck.relearningSteps,
          desiredRetention: deck.desiredRetention,
          reviewCardOrder: deck.reviewCardOrder,
          newCardOrder: deck.newCardOrder,
        },
      };
    }),

  updateDeck: authed
    .route({
      description:
        "Renames the deck or changes the options it is given, keeps the rest, and returns `{ id, name }`.",
    })
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        options: DECK_OPTIONS_SCHEMA.partial().optional(),
      }),
    )
    .handler(
      async ({ input, context }): Promise<{ id: string; name: string }> => {
        const updates = { name: input.name, ...input.options };
        if (Object.values(updates).every((v) => v === undefined)) {
          throw new ORPCError("BAD_REQUEST", {
            message: "No fields to update",
          });
        }
        const [row] = await db
          .update(decksTable)
          .set({ ...updates, updatedAt: ISO_NOW })
          .where(
            and(
              eq(decksTable.id, input.id),
              eq(decksTable.userId, context.userId),
            ),
          )
          .returning({ id: decksTable.id, name: decksTable.name });
        if (!row) {
          throw new ORPCError("NOT_FOUND", {
            message: `Deck ${input.id} not found`,
          });
        }
        return row;
      },
    ),

  deleteDeck: authed
    .route({
      description:
        "Deletes the deck with its cards and their review history, which can't be restored, and returns `{ id }`.",
    })
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }): Promise<{ id: string }> => {
      // Cards and their review logs go with the deck through ON DELETE CASCADE
      const [row] = await db
        .delete(decksTable)
        .where(
          and(
            eq(decksTable.id, input.id),
            eq(decksTable.userId, context.userId),
          ),
        )
        .returning({ id: decksTable.id });
      if (!row) {
        throw new ORPCError("NOT_FOUND", {
          message: `Deck ${input.id} not found`,
        });
      }
      return row;
    }),

  getStats: authed
    .route({
      description:
        "Returns the deck's `cards`, with the counts of all its cards and the cards due on each of the next days, and its `reviews`, with the reviews on each of the past days by card state and rating, and the retention of cards in review.",
    })
    .input(z.object({ id: z.string(), dayRange: DAY_RANGE_SCHEMA }))
    .handler(async ({ input, context }): Promise<DeckStats> => {
      const deck = await getOwnedDeck({
        deckId: input.id,
        userId: context.userId,
      });
      return getDeckStats({ deckId: deck.id, dayRange: input.dayRange });
    }),

  listReviewLogs: authed
    .route({
      description:
        "Returns `{ items, nextCursor? }` with the deck's review history, oldest first, ordered by `reviewedAt`, then `id`. Each log has its `id`, the `cardId` it reviewed, its `rating` from 1 to 4, and `reviewedAt`. `frontMs` and `backMs` are the milliseconds the study page showed the card's front and back while the page was visible, and they are `null` for reviews it didn't time, such as reviews before timing existed, imported histories, and ratings through the API. The card's scheduling state before the review is in `state`, `due`, `stability`, `difficulty`, `scheduledDays`, `learningStep`, and `lastReview`, and the review left it in `stateAfter`, `dueAfter`, `stabilityAfter`, and `difficultyAfter`. `since` is an ISO timestamp that limits the list to reviews from then on, so a local copy fetches only the reviews after its last one. A log carries no word, so join it on `cardId` with the cards from `cards/listCards`, which carry the `bookmarkId`. Deleting a card deletes its logs, so every log's card is in that list. `limit` is at most 1000.",
    })
    .input(
      z.object({
        deckId: z.string(),
        since: TIMESTAMP_SCHEMA.optional(),
        cursor: z.object({ reviewedAt: z.string(), id: z.string() }).optional(),
        limit: z.number().int().min(1).max(1000).optional().default(500),
      }),
    )
    .handler(
      async ({
        input,
        context,
      }): Promise<{
        items: ReviewLogItem[];
        nextCursor?: { reviewedAt: string; id: string };
      }> => {
        await getOwnedDeck({ deckId: input.deckId, userId: context.userId });
        const logRows = await db
          .select(REVIEW_LOG_COLUMNS)
          .from(reviewLogsTable)
          .where(
            and(
              eq(reviewLogsTable.deckId, input.deckId),
              input.since &&
                gte(reviewLogsTable.reviewedAt, input.since.toISOString()),
              input.cursor &&
                sql`(${reviewLogsTable.reviewedAt}, ${reviewLogsTable.id}) > (${input.cursor.reviewedAt}, ${input.cursor.id})`,
            ),
          )
          .orderBy(reviewLogsTable.reviewedAt, reviewLogsTable.id)
          .limit(input.limit + 1);
        const { rows, nextCursor } = slicePage({
          rows: logRows,
          limit: input.limit,
          getCursor: (log) => ({ reviewedAt: log.reviewedAt, id: log.id }),
        });
        return { items: rows, nextCursor };
      },
    ),

  listVideos: authed
    .route({
      description:
        "Returns `{ items }` with every video that has at least one bookmark, all at once and most recently edited first. Each has its `videoId`, `youtubeId`, `title`, `bookmarkCount`, and `cardCount`, the number of its bookmarks that have a card in the deck. Archived videos are left out unless `includeArchived` is true.",
    })
    .input(
      z.object({
        deckId: z.string(),
        includeArchived: z.boolean().optional().default(false),
      }),
    )
    .handler(
      async ({
        input,
        context,
      }): Promise<{
        items: {
          videoId: number;
          youtubeId: string;
          title: string;
          bookmarkCount: number;
          /** A bookmark has at most one card in a deck */
          cardCount: number;
        }[];
      }> => {
        await getOwnedDeck({ deckId: input.deckId, userId: context.userId });
        const items = await db
          .select({
            videoId: videosTable.id,
            youtubeId: videosTable.youtubeId,
            title: videosTable.title,
            bookmarkCount: count(),
            // Counting bookmark_id rather than id lets the probe read only the
            // unique (deck_id, bookmark_id) index
            cardCount: count(cardsTable.bookmarkId),
          })
          .from(videosTable)
          .innerJoin(bookmarksTable, eq(bookmarksTable.videoId, videosTable.id))
          .leftJoin(
            cardsTable,
            and(
              eq(cardsTable.deckId, input.deckId),
              eq(cardsTable.bookmarkId, bookmarksTable.id),
            ),
          )
          .where(
            and(
              eq(videosTable.userId, context.userId),
              input.includeArchived
                ? undefined
                : isNull(videosTable.archivedAt),
            ),
          )
          .groupBy(videosTable.id)
          .orderBy(desc(videosTable.editedAt), desc(videosTable.id));
        return { items };
      },
    ),
});

/** Get a deck that belongs to the user */
export async function getOwnedDeck({
  deckId,
  userId,
}: {
  deckId: string;
  userId: number;
}) {
  const deck = await db
    .select()
    .from(decksTable)
    .where(and(eq(decksTable.id, deckId), eq(decksTable.userId, userId)))
    .get();
  if (!deck) {
    throw new ORPCError("NOT_FOUND", { message: `Deck ${deckId} not found` });
  }
  return deck;
}
