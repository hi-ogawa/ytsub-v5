import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { Rating, State } from "ts-fsrs";
import {
  type DayRange,
  type DeckStats,
  mapToReviewGroup,
  type ReviewCounts,
  STATS_DAYS,
} from "../../lib/scheduling.ts";
import { add24HourDays } from "../../utils/date.ts";
import { db } from "./db.ts";
import { cardsTable, reviewLogsTable } from "./schema.ts";

const DAY_SECONDS = 24 * 60 * 60;

/**
 * Count the deck's cards by state and by due date from `dayRange` on, and its
 * reviews up to the end of `dayRange` by day and card state, with their
 * retention
 */
export async function getDeckStats({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}): Promise<DeckStats> {
  const dueEnd = add24HourDays(dayRange.end, STATS_DAYS - 1);
  // Days from the current one, where overdue cards count as today
  const dueDaySql = sql<number>`max(0, ${getDaysSinceSql({
    column: cardsTable.due,
    start: add24HourDays(dayRange.end, -1),
  })})`;
  const reviewStart = add24HourDays(dayRange.start, 1 - STATS_DAYS);
  // Today is the last day, even when a clock change makes it 25 hours
  const reviewDaySql = sql<number>`min(${sql.raw(String(STATS_DAYS - 1))}, ${getDaysSinceSql(
    { column: reviewLogsTable.reviewedAt, start: reviewStart },
  )})`;
  const [stateRows, dueRows, reviewRows] = await db.batch([
    db
      .select({ state: cardsTable.state, count: count() })
      .from(cardsTable)
      .where(eq(cardsTable.deckId, deckId))
      .groupBy(cardsTable.state),
    db
      .select({ day: dueDaySql, count: count() })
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
      .groupBy(dueDaySql),
    db
      .select({
        day: reviewDaySql,
        state: reviewLogsTable.state,
        count: count(),
        forgotten: sql<number>`count(*) filter (where ${reviewLogsTable.rating} = ${Rating.Again})`,
      })
      .from(reviewLogsTable)
      .where(
        and(
          eq(reviewLogsTable.deckId, deckId),
          gte(reviewLogsTable.reviewedAt, reviewStart.toISOString()),
          lt(reviewLogsTable.reviewedAt, dayRange.end.toISOString()),
        ),
      )
      .groupBy(reviewDaySql, reviewLogsTable.state),
  ]);

  const counts: ReviewCounts = { new: 0, learning: 0, review: 0 };
  for (const row of stateRows) {
    counts[mapToReviewGroup(row.state)] += row.count;
  }
  const due = Array.from({ length: STATS_DAYS }, () => 0);
  for (const row of dueRows) {
    due[row.day] = row.count;
  }

  const days = Array.from({ length: STATS_DAYS }, (): ReviewCounts => ({
    new: 0,
    learning: 0,
    review: 0,
  }));
  const retention = { remembered: 0, total: 0 };
  for (const row of reviewRows) {
    days[row.day][mapToReviewGroup(row.state)] += row.count;
    if (row.state === State.Review) {
      retention.remembered += row.count - row.forgotten;
      retention.total += row.count;
    }
  }

  return { cards: { counts, due }, reviews: { days, retention } };
}

/** Whole 24-hour steps from `start` to an ISO timestamp column, truncated toward zero */
function getDaysSinceSql({
  column,
  start,
}: {
  column: typeof cardsTable.due | typeof reviewLogsTable.reviewedAt;
  start: Date;
}) {
  const startSeconds = Math.floor(start.getTime() / 1000);
  // Inlined, because D1 binds numbers as REAL, which would make the division
  // fractional
  return sql`(unixepoch(${column}) - ${sql.raw(String(startSeconds))}) / ${sql.raw(String(DAY_SECONDS))}`;
}
