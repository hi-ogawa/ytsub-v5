import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { type Grade, Rating, State } from "ts-fsrs";
import {
  type DayRange,
  type DeckStats,
  mapToCardStageType,
  mapToRatingType,
  type RatingCounts,
  type StudyCounts,
  STATS_DAYS,
} from "../../lib/scheduling.ts";
import { add24HourDays } from "../../utils/date.ts";
import { db } from "./db.ts";
import { cardsTable, reviewLogsTable } from "./schema.ts";

/**
 * Count the deck's cards by state and by due date from `dayRange` on, with the
 * daily load of its cards in review, and its reviews up to the end of
 * `dayRange` by day, both by card state and by rating, with their retention
 */
export async function getDeckStats({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}): Promise<DeckStats> {
  const [stateRows, dueRows, reviewRows] = await db.batch([
    selectStateCountsSql({ deckId }),
    selectDueCountsSql({ deckId, dayRange }),
    selectReviewCountsSql({ deckId, dayRange }),
  ]);

  const counts: StudyCounts = { new: 0, learning: 0, review: 0 };
  let dailyLoad = 0;
  for (const row of stateRows) {
    counts[mapToCardStageType(row.state)] += row.count;
    if (row.state === State.Review) {
      dailyLoad = row.dailyLoad;
    }
  }
  const due = Array.from({ length: STATS_DAYS }, () => 0);
  for (const row of dueRows) {
    due[row.day] = row.count;
  }

  const days = Array.from({ length: STATS_DAYS }, (): StudyCounts => ({
    new: 0,
    learning: 0,
    review: 0,
  }));
  const ratings = Array.from({ length: STATS_DAYS }, (): RatingCounts => ({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  }));
  const retention = { remembered: 0, total: 0 };
  for (const row of reviewRows) {
    days[row.day][mapToCardStageType(row.state)] += row.count;
    ratings[row.day][mapToRatingType(row.rating as Grade)] += row.count;
    if (row.state === State.Review) {
      if (row.rating !== Rating.Again) {
        retention.remembered += row.count;
      }
      retention.total += row.count;
    }
  }

  return {
    cards: { counts, due, dailyLoad },
    reviews: { days, ratings, retention },
  };
}

/**
 * The deck's cards counted by state, with the reviews a day they average over
 * their intervals
 */
function selectStateCountsSql({ deckId }: { deckId: string }) {
  return db
    .select({
      state: cardsTable.state,
      count: count(),
      dailyLoad: sql<number>`total(1.0 / max(1, ${cardsTable.scheduledDays}))`,
    })
    .from(cardsTable)
    .where(eq(cardsTable.deckId, deckId))
    .groupBy(cardsTable.state);
}

/** The deck's scheduled cards counted by due day, from the current day for `STATS_DAYS` days */
function selectDueCountsSql({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}) {
  const dueEnd = add24HourDays(dayRange.end, STATS_DAYS - 1);
  // Days from the current one, where overdue cards count as today
  const daySql = sql<number>`max(0, ${getDaysSinceSql({
    column: cardsTable.due,
    start: add24HourDays(dayRange.end, -1),
  })})`;
  return db
    .select({ day: daySql, count: count() })
    .from(cardsTable)
    .where(
      and(
        eq(cardsTable.deckId, deckId),
        // A new card's due date only sets its order
        inArray(cardsTable.state, [
          State.Learning,
          State.Review,
          State.Relearning,
        ]),
        lt(cardsTable.due, dueEnd.toISOString()),
      ),
    )
    .groupBy(daySql);
}

/** The deck's reviews counted by day, card state, and rating, for the `STATS_DAYS` days up to the end of `dayRange` */
function selectReviewCountsSql({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}) {
  const start = add24HourDays(dayRange.start, 1 - STATS_DAYS);
  // Today is the last day, even when a clock change makes it 25 hours
  const daySql = sql<number>`min(${sql.raw(String(STATS_DAYS - 1))}, ${getDaysSinceSql(
    { column: reviewLogsTable.reviewedAt, start },
  )})`;
  return db
    .select({
      day: daySql,
      state: reviewLogsTable.state,
      rating: reviewLogsTable.rating,
      count: count(),
    })
    .from(reviewLogsTable)
    .where(
      and(
        eq(reviewLogsTable.deckId, deckId),
        gte(reviewLogsTable.reviewedAt, start.toISOString()),
        lt(reviewLogsTable.reviewedAt, dayRange.end.toISOString()),
      ),
    )
    .groupBy(daySql, reviewLogsTable.state, reviewLogsTable.rating);
}

const DAY_SECONDS = 24 * 60 * 60;

/** Whole 24-hour steps from `start` to an ISO timestamp column, truncated toward zero */
function getDaysSinceSql({
  column,
  start,
}: {
  column: typeof cardsTable.due | typeof reviewLogsTable.reviewedAt;
  start: Date;
}) {
  const startSeconds = Math.floor(start.getTime() / 1000);
  // Inlined rather than bound as parameters, because D1 binds numbers as REAL,
  // which would make the division fractional
  return sql`(unixepoch(${column}) - ${sql.raw(String(startSeconds))}) / ${sql.raw(String(DAY_SECONDS))}`;
}
