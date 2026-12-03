import { and, asc, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { SelectResultFields } from "drizzle-orm/query-builders/select.types";
import {
  DefaultScheduler,
  type DefaultSchedulerCardInput,
  type Grade,
  State,
} from "ts-fsrs";
import z from "zod";
import type { ReviewCounts } from "../lib/scheduling.ts";
import { db } from "./db.ts";
import { bookmarks, cards, decks, reviewLogs, videos } from "./schema.ts";

type DeckRow = typeof decks.$inferSelect;
type CardRow = typeof cards.$inferSelect;
/** The card's scheduler state, which a review rewrites */
type CardSchedule = Omit<CardRow, "id" | "deckId" | "bookmarkId">;
type ReviewLogInsert = typeof reviewLogs.$inferInsert;

/** Anki's default, which brings a card rated Again back in the same session */
const LEARN_AHEAD_MS = 20 * 60_000;

const TIMESTAMP_SCHEMA = z.iso.datetime().transform((value) => new Date(value));

/**
 * The client's current day as a half-open range, which the client computes
 * from its time zone and rollover hour
 */
export const DAY_RANGE_SCHEMA = z
  .object({ start: TIMESTAMP_SCHEMA, end: TIMESTAMP_SCHEMA })
  .refine((range) => range.start < range.end, "end must be after start");

type DayRange = z.infer<typeof DAY_RANGE_SCHEMA>;

const CARD_COLUMNS = {
  id: cards.id,
  deckId: cards.deckId,
  bookmarkId: cards.bookmarkId,
  // SelectResultFields doesn't see the left join, so the video's columns name
  // their null here. The alias keeps videos.id from overwriting cards.id, since
  // Drizzle maps D1 batch results by column name.
  videoId: sql<number | null>`${videos.id}`.as("video_id"),
  youtubeId: sql<string | null>`${videos.youtubeId}`.as("youtube_id"),
  state: cards.state,
  due: cards.due,
  stability: cards.stability,
  difficulty: cards.difficulty,
  reps: cards.reps,
  lapses: cards.lapses,
  lastReview: cards.lastReview,
};

/** A card and the video its bookmark is on, which is null when the bookmark is gone */
type QueueCard = SelectResultFields<typeof CARD_COLUMNS>;

/** The next card, absent once today's queue is finished, with the cards left today */
interface Queue {
  card?: QueueCard;
  counts: ReviewCounts;
}

/** Select cards with their bookmark's video, for `CARD_COLUMNS` */
export function selectCards() {
  return db
    .select(CARD_COLUMNS)
    .from(cards)
    .leftJoin(bookmarks, eq(cards.bookmarkId, bookmarks.id))
    .leftJoin(videos, eq(bookmarks.videoId, videos.id));
}

/**
 * The next card of the deck's queue and the counts for `dayRange`, following Anki's
 * v3 scheduler with its default options. Learning cards come first once due,
 * then reviews and new cards up to what the day's limits leave, and last the
 * learning cards due within the learn-ahead limit.
 */
export async function getQueue({
  deck,
  dayRange,
  now,
}: {
  deck: DeckRow;
  dayRange: DayRange;
  now: Date;
}): Promise<Queue> {
  const done = await getDoneToday({ deckId: deck.id, dayRange });
  const newLeft = Math.max(0, deck.newPerDay - done.new);
  const reviewLeft = Math.max(0, deck.reviewsPerDay - done.review);
  const learnAheadEnd = new Date(now.getTime() + LEARN_AHEAD_MS).toISOString();

  const learningWhere = and(
    eq(cards.deckId, deck.id),
    inArray(cards.state, [State.Learning, State.Relearning]),
    lt(cards.due, learnAheadEnd),
  );
  // One state at a time, so the index yields the earliest card without
  // joining every learning card's bookmark before sorting
  const learnAheadWhere = (state: State) =>
    and(
      eq(cards.deckId, deck.id),
      eq(cards.state, state),
      lt(cards.due, learnAheadEnd),
    );
  const reviewWhere = and(
    eq(cards.deckId, deck.id),
    eq(cards.state, State.Review),
    lt(cards.due, dayRange.end.toISOString()),
  );
  const newWhere = and(eq(cards.deckId, deck.id), eq(cards.state, State.New));
  // The new and review counts stop at today's limits, so they read at most that many rows
  const countUpTo = (where: typeof newWhere, limit: number) =>
    db
      .select({ count: count() })
      .from(
        db
          .select({ id: cards.id })
          .from(cards)
          .where(where)
          .limit(limit)
          .as("limited"),
      );
  const [
    [learningCount],
    [reviewCount],
    [newCount],
    [learningCandidate],
    [relearningCandidate],
    [reviewCard],
    [newCard],
  ] = await db.batch([
    db.select({ count: count() }).from(cards).where(learningWhere),
    countUpTo(reviewWhere, reviewLeft),
    countUpTo(newWhere, newLeft),
    selectCards()
      .where(learnAheadWhere(State.Learning))
      .orderBy(asc(cards.due))
      .limit(1),
    selectCards()
      .where(learnAheadWhere(State.Relearning))
      .orderBy(asc(cards.due))
      .limit(1),
    selectCards().where(reviewWhere).orderBy(asc(cards.due)).limit(1),
    // New cards keep the order they were created in
    selectCards()
      .where(newWhere)
      .orderBy(asc(cards.due), sql`${cards}.rowid`)
      .limit(1),
  ]);
  const counts: ReviewCounts = {
    new: newCount.count,
    learning: learningCount.count,
    review: reviewCount.count,
  };

  const learningCard = [learningCandidate, relearningCandidate]
    .filter((candidate) => candidate !== undefined)
    .sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  let card: QueueCard | undefined = learningCard;
  if (!learningCard || learningCard.due > now.toISOString()) {
    if (counts.review > 0 || counts.new > 0) {
      card = shouldShowNew({ done, counts }) ? newCard : reviewCard;
    }
  }
  return { card, counts };
}

/** Today's reviews of new cards and of review cards, which count against the daily limits */
async function getDoneToday({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}): Promise<{ new: number; review: number }> {
  // Filtered counts rather than GROUP BY, whose sort reads each row again
  const countState = (state: State) =>
    sql<number>`count(*) filter (where ${reviewLogs.state} = ${state})`;
  const [done] = await db
    .select({ new: countState(State.New), review: countState(State.Review) })
    .from(reviewLogs)
    .where(
      and(
        eq(reviewLogs.deckId, deckId),
        gte(reviewLogs.reviewedAt, dayRange.start.toISOString()),
        lt(reviewLogs.reviewedAt, dayRange.end.toISOString()),
      ),
    );
  return done;
}

/**
 * Anki's default mixes new cards evenly among reviews. Without a session to
 * keep that order in, the share of each kind already done today decides.
 */
function shouldShowNew({
  done,
  counts,
}: {
  done: { new: number; review: number };
  counts: ReviewCounts;
}): boolean {
  if (counts.new === 0) {
    return false;
  }
  if (counts.review === 0) {
    return true;
  }
  const newProgress = done.new / (done.new + counts.new);
  const reviewProgress = done.review / (done.review + counts.review);
  return newProgress < reviewProgress;
}

/**
 * Compute a review with ts-fsrs, returning the card's new state and the log
 * row. FSRS-6, which Anki uses, keeps the deck's learning steps, while
 * ts-fsrs's default FSRS-7 lets the model lengthen them.
 */
export async function scheduleReview({
  deck,
  card,
  rating,
  now,
}: {
  deck: DeckRow;
  card: CardRow;
  rating: Grade;
  now: Date;
}) {
  const scheduler = await DefaultScheduler({
    version: "FSRS-6",
    desiredRetention: deck.desiredRetention,
    learningSteps: deck.learningSteps,
    relearningSteps: deck.relearningSteps,
    enableFuzz: true,
  });
  const result = scheduler.review({
    card: toSchedulerCard(card),
    grade: rating,
    now,
  });
  const next = result.card;
  const update: CardSchedule = {
    state: next.state,
    due: next.dueAt.toISOString(),
    stability: next.stability,
    difficulty: next.difficulty,
    scheduledDays: next.scheduledDays,
    learningStep: next.learningStep,
    reps: next.reps,
    lapses: next.lapses,
    lastReview: next.lastReviewAt?.toISOString() ?? null,
  };
  const log: ReviewLogInsert = {
    id: crypto.randomUUID(),
    cardId: card.id,
    deckId: deck.id,
    rating,
    reviewedAt: now.toISOString(),
    state: card.state,
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    lastReview: card.lastReview,
    stateAfter: update.state,
    dueAfter: update.due,
    stabilityAfter: update.stability,
    difficultyAfter: update.difficulty,
  };
  return { update, log };
}

function toSchedulerCard(card: CardRow): DefaultSchedulerCardInput<"FSRS-6"> {
  return {
    cardId: card.id,
    state: card.state,
    // ts-fsrs counts relearning cards as learning too
    scheduleStatus:
      card.state === State.New
        ? "new"
        : card.state === State.Review
          ? "review"
          : "learning",
    dueAt: new Date(card.due),
    lastReviewAt: card.lastReview ? new Date(card.lastReview) : null,
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    reps: card.reps,
    lapses: card.lapses,
  };
}
