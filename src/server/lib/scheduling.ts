import { and, asc, count, eq, gte, inArray, lt, max, sql } from "drizzle-orm";
import type { SelectResultFields } from "drizzle-orm/query-builders/select.types";
import type { SQLiteSelect } from "drizzle-orm/sqlite-core";
import {
  dateChrono,
  DEFAULT_MAXIMUM_INTERVAL,
  type DefaultSchedulerCardInput,
  defineChrono,
  defineScheduler,
  type Grade,
  Rating,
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
import {
  type DayRange,
  type UpcomingLearning,
  type NewCardOrder,
  type RatingIntervals,
  type ReviewCardOrder,
  type StudyCounts,
} from "../../lib/scheduling.ts";
import { count24HourDays, MINUTE_MS } from "../../utils/date.ts";
import { hashString } from "../../utils/math.ts";
import { db } from "./db.ts";
import {
  bookmarksTable,
  cardsTable,
  decksTable,
  reviewLogsTable,
  videosTable,
} from "./schema.ts";

type DeckRow = typeof decksTable.$inferSelect;
type CardRow = typeof cardsTable.$inferSelect;
/** The card's scheduler state, which a review rewrites */
type CardSchedule = Omit<
  CardRow,
  "id" | "deckId" | "bookmarkId" | "position" | "createdAt" | "updatedAt"
>;
type ScheduledCard = Pick<CardRow, "id"> & CardSchedule;
type ReviewLogRow = typeof reviewLogsTable.$inferSelect;
type ReviewLogInsert = typeof reviewLogsTable.$inferInsert;

/** Anki's default, which brings a card rated Again back in the same session */
const LEARN_AHEAD_MS = 20 * MINUTE_MS;

const CARD_COLUMNS = {
  id: cardsTable.id,
  deckId: cardsTable.deckId,
  bookmarkId: cardsTable.bookmarkId,
  // The alias keeps videos.id from overwriting cards.id, since Drizzle maps D1
  // batch results by column name
  videoId: sql<number>`${videosTable.id}`.as("video_id"),
  youtubeId: sql<string>`${videosTable.youtubeId}`.as("youtube_id"),
  state: cardsTable.state,
  due: cardsTable.due,
  stability: cardsTable.stability,
  difficulty: cardsTable.difficulty,
  scheduledDays: cardsTable.scheduledDays,
  learningStep: cardsTable.learningStep,
  reps: cardsTable.reps,
  lapses: cardsTable.lapses,
  lastReview: cardsTable.lastReview,
};

/** A card and the video its bookmark is on */
type CardWithVideo = SelectResultFields<typeof CARD_COLUMNS>;

/** A card with how long each rating would put it off */
type CardWithRatingIntervals = CardWithVideo & { intervals: RatingIntervals };

/** The next card, absent once today's queue is finished, with the cards left today */
interface StudyQueue {
  card?: CardWithRatingIntervals;
  counts: StudyCounts;
  upcomingLearning?: UpcomingLearning;
}

/** Select cards with their video, for `CARD_COLUMNS` */
export function selectCardsSql({ userId }: { userId: number }) {
  return joinCardVideoSql({
    query: db.select(CARD_COLUMNS).from(cardsTable).$dynamic(),
    userId,
  });
}

/**
 * Select cards with their video, as `selectCardsSql` does, with the creation
 * time and rowid that order the card list
 */
export function selectCardsWithSortKeySql({ userId }: { userId: number }) {
  return joinCardVideoSql({
    query: db
      .select({
        ...CARD_COLUMNS,
        createdAt: cardsTable.createdAt,
        rowid: sql<number>`${cardsTable}.rowid`.as("card_rowid"),
      })
      .from(cardsTable)
      .$dynamic(),
    userId,
  });
}

/**
 * Join each card's bookmark and its video, keeping only the cards whose
 * bookmark is on one of the user's videos, which are the cards the study page
 * can show. Bookmark ids are global, so a deleted bookmark's id can come back as
 * another user's bookmark, and only the user's own videos join.
 */
function joinCardVideoSql<TQuery extends SQLiteSelect>({
  query,
  userId,
}: {
  query: TQuery;
  userId: number;
}) {
  return query
    .innerJoin(bookmarksTable, eq(cardsTable.bookmarkId, bookmarksTable.id))
    .innerJoin(
      videosTable,
      and(
        eq(bookmarksTable.videoId, videosTable.id),
        eq(videosTable.userId, userId),
      ),
    );
}

/**
 * The next card of the deck's queue and the counts for `dayRange`, following
 * Anki's v3 scheduler with new cards shown before reviews. Learning cards come
 * first once due, then new cards and reviews up to what the day's limits
 * leave, and last the learning cards due within the learn-ahead limit. The
 * learning cards due later today come apart, for the finish screen.
 */
export async function getStudyQueue({
  deck,
  dayRange,
  now,
}: {
  deck: DeckRow;
  dayRange: DayRange;
  now: Date;
}): Promise<StudyQueue> {
  const reviewed = await countReviews({ deckId: deck.id, dayRange });
  const newLeft = Math.max(0, deck.newPerDay - reviewed.new);
  const reviewLeft = Math.max(0, deck.reviewsPerDay - reviewed.review);
  const learnAheadEnd = new Date(now.getTime() + LEARN_AHEAD_MS).toISOString();

  const dayEnd = dayRange.end.toISOString();

  // Every learning card due today, and any past the day's end but within the
  // learn-ahead limit, read in one query and split below. SQLite reads the due
  // index in order only within one state, so the two states are sorted in
  // memory, which costs about a row per card on the few learning cards a day has.
  const learningWhereSql = and(
    eq(cardsTable.deckId, deck.id),
    inArray(cardsTable.state, [State.Learning, State.Relearning]),
    lt(cardsTable.due, learnAheadEnd > dayEnd ? learnAheadEnd : dayEnd),
  );
  const reviewWhereSql = and(
    eq(cardsTable.deckId, deck.id),
    eq(cardsTable.state, State.Review),
    lt(cardsTable.due, dayEnd),
  );
  const newWhereSql = and(
    eq(cardsTable.deckId, deck.id),
    eq(cardsTable.state, State.New),
  );
  // The new and review counts stop at today's limits, so they read at most that many rows
  const countUpToSql = (whereSql: typeof newWhereSql, limit: number) =>
    db.select({ count: count() }).from(
      joinCardVideoSql({
        query: db.select({ id: cardsTable.id }).from(cardsTable).$dynamic(),
        userId: deck.userId,
      })
        .where(whereSql)
        .limit(limit)
        .as("limited"),
    );
  const [learningCards, [newCount], reviewCards, [newCard]] = await db.batch([
    selectCardsSql({ userId: deck.userId })
      .where(learningWhereSql)
      .orderBy(asc(cardsTable.due)),
    countUpToSql(newWhereSql, newLeft),
    // Every review card today's limit leaves, which gives both the review count
    // and the next review. Past the limit, the most overdue cards stay.
    selectCardsSql({ userId: deck.userId })
      .where(reviewWhereSql)
      .orderBy(asc(cardsTable.due))
      .limit(reviewLeft),
    selectCardsSql({ userId: deck.userId })
      .where(newWhereSql)
      .orderBy(...orderNewCardsSql(deck.newCardOrder))
      .limit(1),
  ]);
  // The cards come sorted by due time, so the upcoming ones follow those due within the limit
  const learnAheadCards = learningCards.filter(
    (card) => card.due < learnAheadEnd,
  );
  const upcomingCards = learningCards.slice(learnAheadCards.length);
  const counts: StudyCounts = {
    new: newCount.count,
    learning: learnAheadCards.length,
    review: reviewCards.length,
  };

  const learningCard = learnAheadCards[0];
  const card =
    // Learning cards come first once they're due
    learningCard && learningCard.due <= now.toISOString()
      ? learningCard
      : counts.new > 0
        ? newCard
        : counts.review > 0
          ? pickReviewCard({
              cards: reviewCards,
              order: deck.reviewCardOrder,
              dayStart: dayRange.start,
            })
          : // With nothing else left, learn ahead
            learningCard;
  return {
    card:
      card &&
      attachRatingIntervals({ card, deck, dayStart: dayRange.start, now }),
    counts,
    upcomingLearning: upcomingCards[0] && {
      count: upcomingCards.length,
      nextReadyAt: new Date(
        Date.parse(upcomingCards[0].due) - LEARN_AHEAD_MS,
      ).toISOString(),
    },
  };
}

/**
 * The sort that picks the next new card, which reads one row from an index of
 * `(deck_id, state, due)` or `(deck_id, state, position)`
 */
function orderNewCardsSql(order: NewCardOrder) {
  switch (order) {
    case "added": {
      // A new card is due when it was created
      return [asc(cardsTable.due), sql`${cardsTable}.rowid`];
    }
    case "random": {
      // Each card draws its position above the cards already introduced, so
      // every remaining new card is equally likely next (`drawNewCardPosition`)
      return [asc(cardsTable.position)];
    }
  }
}

/**
 * A position for a card created now, for the random new card order, which
 * introduces the new card with the smallest position. The cursor is the
 * largest position among the deck's cards that are no longer new, and drawing
 * `cursor + Exp(1)` puts the card at a uniform place among the remaining new
 * cards.
 * See docs/concepts/random-new-card-order.md.
 */
export function drawNewCardPosition({ cursor }: { cursor: number }) {
  return cursor - Math.log(1 - Math.random());
}

/**
 * The cursor `drawNewCardPosition` draws above, which is the largest position
 * among the deck's cards that are no longer new, or 0 when there are none.
 * Undoing a rating moves it back with the card, since it comes from the cards.
 */
export async function getNewCardPositionCursor({ deckId }: { deckId: string }) {
  // One max per state reads one index row each, where a max over the three
  // states would read every card no longer new
  const maxPositionSql = (state: State) =>
    db
      .select({ position: max(cardsTable.position) })
      .from(cardsTable)
      .where(and(eq(cardsTable.deckId, deckId), eq(cardsTable.state, state)));
  const results = await db.batch([
    maxPositionSql(State.Learning),
    maxPositionSql(State.Review),
    maxPositionSql(State.Relearning),
  ]);
  return Math.max(0, ...results.map(([row]) => row?.position ?? 0));
}

/** The first of the review cards, which come sorted by due time, in the deck's review order */
function pickReviewCard({
  cards,
  order,
  dayStart,
}: {
  cards: CardWithVideo[];
  order: ReviewCardOrder;
  dayStart: Date;
}) {
  switch (order) {
    case "due": {
      return cards[0];
    }
    case "dueDayRandom": {
      // By due day, then by a hash of the day and the card, which shuffles the
      // cards due on the same day as Anki's default review order does. The
      // hash keeps the order the same through the day, and a reviewed card
      // moves to a later day without disturbing the others.
      const sortable = cards.map((card) => ({
        card,
        day: count24HourDays({ from: dayStart, to: new Date(card.due) }),
        hash: hashString(`${dayStart.toISOString()}:${card.id}`),
      }));
      return sortable.sort((a, b) => a.day - b.day || a.hash - b.hash)[0]?.card;
    }
  }
}

/** Add how long each rating made at `now` would put the card off */
export function attachRatingIntervals({
  card,
  deck,
  dayStart,
  now,
}: {
  card: CardWithVideo;
  deck: DeckRow;
  dayStart: Date;
  now: Date;
}): CardWithRatingIntervals {
  return {
    ...card,
    intervals: previewIntervals({
      scheduler: createScheduler({ deck, dayStart }),
      deck,
      card,
      now,
    }),
  };
}

/** Reviews of new cards and of review cards in the day range, which count against the daily limits */
async function countReviews({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}): Promise<{ new: number; review: number }> {
  // Filtered counts rather than GROUP BY, whose sort reads each row again
  const countStateSql = (state: State) =>
    sql<number>`count(*) filter (where ${reviewLogsTable.state} = ${state})`;
  const [reviewed] = await db
    .select({
      new: countStateSql(State.New),
      review: countStateSql(State.Review),
    })
    .from(reviewLogsTable)
    .where(
      and(
        eq(reviewLogsTable.deckId, deckId),
        gte(reviewLogsTable.reviewedAt, dayRange.start.toISOString()),
        lt(reviewLogsTable.reviewedAt, dayRange.end.toISOString()),
      ),
    );
  return reviewed;
}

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
  deck: DeckRow;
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

/**
 * ts-fsrs's `dateChrono`, counting days in 24-hour steps from `dayStart`, the
 * start of the user's current day, instead of by UTC date. Anki also counts
 * every review's days from the current one, so a past daylight-saving change or
 * trip moves the boundary of the days before it.
 */
function createDayChrono({ dayStart }: { dayStart: Date }) {
  return defineChrono({
    ...dateChrono,
    create: (context) => ({
      ...dateChrono.create(context),
      difference: (from, to) =>
        count24HourDays({ from: dayStart, to }) -
        count24HourDays({ from: dayStart, to: from }),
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
  deck: DeckRow;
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
  deck: DeckRow;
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

/** The card's state before the review in `log`, which must be its latest */
export function revertReview({
  card,
  log,
}: {
  card: CardRow;
  log: ReviewLogRow;
}): CardSchedule {
  // The log doesn't store reps and lapses, so undo reverses what ts-fsrs did:
  // every review adds a rep, and Again on a card in review adds a lapse
  const isLapse = log.state === State.Review && log.rating === Rating.Again;
  return {
    state: log.state,
    due: log.due,
    stability: log.stability,
    difficulty: log.difficulty,
    scheduledDays: log.scheduledDays,
    learningStep: log.learningStep,
    reps: card.reps - 1,
    lapses: card.lapses - (isLapse ? 1 : 0),
    lastReview: log.lastReview,
  };
}

/** Compute how long each rating made at `now` would put the card off */
function previewIntervals({
  scheduler,
  deck,
  card,
  now,
}: {
  scheduler: Scheduler;
  deck: DeckRow;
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
  deck: DeckRow;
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
