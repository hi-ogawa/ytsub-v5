import {
  dateChrono,
  DEFAULT_MAXIMUM_INTERVAL,
  type DefaultSchedulerCardInput,
  defineChrono,
  defineScheduler,
  type Grade,
  State,
} from "ts-fsrs";
import {
  schedulerDesiredRetentionMiddleware,
  schedulerFuzzingMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerStatsMiddleware,
} from "ts-fsrs/middlewares";
import { FSRS6_DEFAULT_WEIGHTS, FSRS6Model } from "ts-fsrs/models/fsrs-6";
import type { cards, decks, reviewLogs } from "../server/schema.ts";
import type { RatingIntervals } from "./scheduling.ts";

type CardRow = typeof cards.$inferSelect;
/** The card's scheduler state, which a review rewrites */
export type CardSchedule = Omit<
  CardRow,
  "id" | "deckId" | "bookmarkId" | "createdAt" | "updatedAt"
>;
type ScheduledCard = Pick<CardRow, "id"> & CardSchedule;
/** The deck's id and the options that decide when a card comes back */
export type SchedulerDeck = Pick<
  typeof decks.$inferSelect,
  "id" | "learningSteps" | "relearningSteps" | "desiredRetention"
>;
type ReviewLogInsert = typeof reviewLogs.$inferInsert;

/** Anki's default, which brings a card rated Again back in the same session */
export const LEARN_AHEAD_MS = 20 * 60_000;

/**
 * The ts-fsrs scheduler for the deck's options, counting days from the start
 * of the user's current day. FSRS-6, which Anki uses, keeps the deck's
 * learning steps, while ts-fsrs's default FSRS-7 lets the model lengthen them.
 *
 * This is ts-fsrs's `DefaultScheduler` for FSRS-6 with its own chrono, which
 * `DefaultScheduler` doesn't take. The middlewares and the config follow it.
 */
export function createScheduler({
  deck,
  dayStart,
}: {
  deck: SchedulerDeck;
  dayStart: Date;
}) {
  return defineScheduler({
    model: FSRS6Model,
    chrono: createDayChrono({ dayStart }),
  })
    .use(
      schedulerDesiredRetentionMiddleware,
      schedulerFuzzingMiddleware,
      schedulerStatsMiddleware,
      schedulerScheduledDaysMiddleware,
      schedulerLearningStepsMiddleware,
      schedulerMaximumIntervalMiddleware,
      schedulerMonotonicIntervalMiddleware,
    )
    .create({
      config: {
        weights: [...FSRS6_DEFAULT_WEIGHTS],
        enableShortTerm: true,
        numRelearningSteps: deck.relearningSteps.length,
        desiredRetention: deck.desiredRetention,
        learningSteps: deck.learningSteps,
        relearningSteps: deck.relearningSteps,
        allowModelOverride: false,
        enableFuzz: true,
        maximumInterval: DEFAULT_MAXIMUM_INTERVAL,
      },
    });
}

type Scheduler = ReturnType<typeof createScheduler>;

const DAY_MS = 24 * 60 * 60_000;

/**
 * ts-fsrs's `dateChrono`, counting days in 24-hour steps from `dayStart`, the
 * start of the user's current day, instead of by UTC date. Anki also counts
 * every review's days from the current one, so a past daylight-saving change or
 * trip moves the boundary of the days before it.
 */
function createDayChrono({ dayStart }: { dayStart: Date }) {
  const getDay = (time: Date) =>
    Math.floor((time.getTime() - dayStart.getTime()) / DAY_MS);
  return defineChrono({
    ...dateChrono,
    create: (context) => ({
      ...dateChrono.create(context),
      difference: (from, to) => getDay(to) - getDay(from),
    }),
  });
}

/**
 * Replay a card's reviews in time order, starting from a new card due at
 * `now`, as if each had been made in the app. Returns the card's resulting
 * state and a log row per review.
 */
export function replayReviews({
  scheduler,
  deck,
  cardId,
  reviews,
  now,
}: {
  scheduler: Scheduler;
  deck: SchedulerDeck;
  cardId: string;
  reviews: { rating: Grade; reviewedAt: Date }[];
  now: Date;
}) {
  let card: ScheduledCard = {
    id: cardId,
    state: State.New,
    due: now.toISOString(),
    stability: 0,
    difficulty: 0,
    scheduledDays: 0,
    learningStep: 0,
    reps: 0,
    lapses: 0,
    lastReview: null,
  };
  const logs: ReviewLogInsert[] = [];
  const sorted = reviews.toSorted(
    (a, b) => a.reviewedAt.getTime() - b.reviewedAt.getTime(),
  );
  for (const review of sorted) {
    const { update, log } = scheduleReview({
      scheduler,
      deck,
      card,
      rating: review.rating,
      now: review.reviewedAt,
    });
    card = { id: cardId, ...update };
    logs.push(log);
  }
  return { card, logs };
}

/** Compute a review with ts-fsrs, returning the card's new state and the log row */
export function scheduleReview({
  scheduler,
  deck,
  card,
  rating,
  now,
}: {
  scheduler: Scheduler;
  deck: SchedulerDeck;
  card: ScheduledCard;
  rating: Grade;
  now: Date;
}) {
  const result = scheduler.review({
    card: toSchedulerCard({ card, deck }),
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

/** Compute how long each rating made at `now` would put the card off */
export function previewIntervals({
  scheduler,
  deck,
  card,
  now,
}: {
  scheduler: Scheduler;
  deck: SchedulerDeck;
  card: ScheduledCard;
  now: Date;
}): RatingIntervals {
  const outcomes = scheduler.preview({
    card: toSchedulerCard({ card, deck }),
    now,
  });
  return Object.fromEntries(
    Array.from(outcomes, (outcome) => [
      outcome.grade,
      outcome.card.dueAt.getTime() - now.getTime(),
    ]),
  ) as RatingIntervals;
}

function toSchedulerCard({
  card,
  deck,
}: {
  card: ScheduledCard;
  deck: SchedulerDeck;
}): DefaultSchedulerCardInput<"FSRS-6"> {
  const steps =
    card.state === State.Relearning ? deck.relearningSteps : deck.learningSteps;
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
    // A step past the end of steps the deck since shortened would graduate
    // the card on any rating, so it stays on the last step instead
    learningStep: Math.min(card.learningStep, Math.max(steps.length - 1, 0)),
    reps: card.reps,
    lapses: card.lapses,
  };
}
