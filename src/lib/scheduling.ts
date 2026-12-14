import { type Grade, Rating, State } from "ts-fsrs";
import z from "zod";

export const TIMESTAMP_SCHEMA = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

/**
 * The client's current day as a half-open range, which the client computes
 * from its time zone and rollover hour
 */
export const DAY_RANGE_SCHEMA = z
  .object({ start: TIMESTAMP_SCHEMA, end: TIMESTAMP_SCHEMA })
  .refine((range) => range.start < range.end, "end must be after start");

export type DayRange = z.infer<typeof DAY_RANGE_SCHEMA>;
export type DayRangeInput = z.input<typeof DAY_RANGE_SCHEMA>;

/**
 * A card's stage, as Anki's three user-facing queues show it. ts-fsrs's
 * Learning and Relearning both count as learning
 */
export type CardStageType = "new" | "learning" | "review";

/** A count of cards for each stage, such as the cards left in today's queue */
export type StudyCounts = Record<CardStageType, number>;

/**
 * Milliseconds until the card comes back after each rating. They are durations
 * rather than due times because a rating counts from when it is made, so they
 * stay right while the card is open.
 */
export type RatingIntervals = Record<Grade, number>;

/**
 * The card the queue hands out to study, in any state, pointing at its
 * bookmark in the local session, with the interval each rating would schedule
 */
export type StudyCard = {
  id: string;
  bookmarkId: string;
  youtubeId: string;
  state: State;
  intervals: RatingIntervals;
};

/**
 * The learning and relearning cards due later today, past the learn-ahead
 * limit, which the queue's counts leave out until they come within it, with
 * when the queue hands out the next one
 */
export type UpcomingLearning = { count: number; nextReadyAt: string };

/**
 * The next card, absent once today's queue is finished, with today's counts
 * and, when there are any, the learning cards due later today
 */
export type StudyQueueState = {
  card?: StudyCard;
  counts: StudyCounts;
  upcomingLearning?: UpcomingLearning;
};

export type DeckSummary = { id: string; name: string; counts: StudyCounts };

/** The orders a deck can give the review cards due on the same day */
export const REVIEW_CARD_ORDERS = ["due", "dueDayRandom"] as const;

export type ReviewCardOrder = (typeof REVIEW_CARD_ORDERS)[number];

export const REVIEW_CARD_ORDER_LABELS: Record<ReviewCardOrder, string> = {
  due: "Due date",
  dueDayRandom: "Due date, then random",
};

/** The orders a deck can introduce its new cards in */
export const NEW_CARD_ORDERS = ["added", "random"] as const;

export type NewCardOrder = (typeof NEW_CARD_ORDERS)[number];

export const NEW_CARD_ORDER_LABELS: Record<NewCardOrder, string> = {
  added: "Order added",
  random: "Random",
};

/** The options a deck schedules its cards with, starting from Anki's defaults */
export interface DeckOptions {
  newPerDay: number;
  reviewsPerDay: number;
  /** Steps as ts-fsrs takes them, such as `1m`, `10m`, or `1d` */
  learningSteps: string[];
  relearningSteps: string[];
  desiredRetention: number;
  reviewCardOrder: ReviewCardOrder;
  newCardOrder: NewCardOrder;
}

export interface DeckDetails extends DeckSummary {
  options: DeckOptions;
}

/** A deck with the fields its form edits */
export type DeckEdit = Omit<DeckDetails, "counts">;

/** The days a deck's stats cover, counting today */
export const STATS_DAYS = 30;

export interface CardStats {
  /** All of the deck's cards, where the daily limits don't apply */
  counts: StudyCounts;
  /**
   * Cards due on each of the next `STATS_DAYS` days, starting with today, which
   * includes overdue cards
   */
  due: number[];
  /**
   * The reviews a day the cards in review average, as each comes back once per
   * interval. It leaves out when they come due, so it isn't a forecast.
   */
  dailyLoad: number;
}

export type RatingType = "again" | "hard" | "good" | "easy";

/** A count for each rating a review can give */
export type RatingCounts = Record<RatingType, number>;

export interface ReviewStats {
  /**
   * Reviews on each of the last `STATS_DAYS` days, ending with today, by the
   * card's state before the review and by rating
   */
  days: Record<CardStageType, RatingCounts>[];
  /** Reviews on cards in review, and how many of them weren't rated Again */
  retention: { remembered: number; total: number };
}

export type ReviewDay = ReviewStats["days"][number];

export function createEmptyReviewDay(): ReviewDay {
  const createRatingCounts = (): RatingCounts => ({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });
  return {
    new: createRatingCounts(),
    learning: createRatingCounts(),
    review: createRatingCounts(),
  };
}

export interface DeckStats {
  cards: CardStats;
  reviews: ReviewStats;
}

/**
 * A card with its scheduling state, for agents and card management. Cards
 * whose bookmark is gone from the server aren't listed.
 */
export interface CardListItem {
  id: string;
  deckId: string;
  bookmarkId: string;
  videoId: number;
  youtubeId: string;
  state: State;
  due: string;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningStep: number;
  reps: number;
  lapses: number;
  lastReview: string | null;
  createdAt: string;
}

/** The calls the deck list and deck pages make */
export interface DeckSource {
  listDecks(): Promise<{ items: DeckSummary[] }>;
  createDeck(input: { name: string }): Promise<{ id: string }>;
  getDeck(input: { id: string }): Promise<DeckDetails>;
  updateDeck(input: DeckEdit): Promise<{ id: string }>;
  /** Deletes the deck's cards and their review history too */
  deleteDeck(input: { id: string }): Promise<{ id: string }>;
}

/** The calls the stats page makes */
export interface StatsSource {
  getDeck(input: { id: string }): Promise<DeckDetails>;
  getStats(input: { id: string; dayRange: DayRangeInput }): Promise<DeckStats>;
}

/**
 * The card calls the study page makes. The server owns the queue, so each
 * call returns the next card and the counts instead of the client scheduling
 * anything.
 */
export interface StudySource {
  getStudyQueue(input: { deckId: string }): Promise<StudyQueueState>;
  rateCard(input: {
    id: string;
    rating: Grade;
    frontMs: number;
    backMs: number;
  }): Promise<StudyQueueState>;
  /** Takes back the card's latest rating and returns that card as the next one */
  undoRating(input: { id: string }): Promise<StudyQueueState>;
}

export function mapToCardStageType(state: State): CardStageType {
  switch (state) {
    case State.New: {
      return "new";
    }
    case State.Learning:
    case State.Relearning: {
      return "learning";
    }
    case State.Review: {
      return "review";
    }
  }
}

export function mapToRatingType(rating: Grade): RatingType {
  switch (rating) {
    case Rating.Again: {
      return "again";
    }
    case Rating.Hard: {
      return "hard";
    }
    case Rating.Good: {
      return "good";
    }
    case Rating.Easy: {
      return "easy";
    }
  }
}

/**
 * ts-fsrs learning and relearning steps, such as `1m 10m 1d`, as text the deck
 * page shows and the deck form edits
 */
export function formatLearningSteps(steps: string[]) {
  return steps.join(" ");
}

export function parseLearningSteps(text: string) {
  return text.split(/\s+/).filter(Boolean);
}

/** Rounded, because a product such as `0.83 * 100` isn't exact */
export function formatRetentionPercent(retention: number) {
  return Number((retention * 100).toFixed(2));
}

/** The hour a review day starts, as in Anki, so a late night counts as the day before */
const ROLLOVER_HOUR = 4;

declare global {
  /** The rollover hour e2e tests set, standing in for a setting the app doesn't have yet */
  var __e2e_rolloverHour: number | undefined;
}

export function getTodayRange(): DayRangeInput {
  return getDayRange(new Date(), {
    rolloverHour: globalThis.__e2e_rolloverHour ?? ROLLOVER_HOUR,
  });
}

/**
 * The local review day containing `now`, as the half-open range the server
 * takes. Both ends are computed in local time, because a day across a
 * daylight-saving change isn't 24 hours long.
 */
export function getDayRange(
  now: Date,
  { rolloverHour }: { rolloverHour: number },
): DayRangeInput {
  const start = new Date(now);
  start.setHours(rolloverHour, 0, 0, 0);
  if (start > now) {
    start.setDate(start.getDate() - 1);
  }
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
