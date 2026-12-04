import { and, count, eq, inArray, lt, sql } from "drizzle-orm";
import { State } from "ts-fsrs";
import {
  type CardStats,
  type DayRange,
  getCountKey,
  type ReviewCounts,
  STATS_DAYS,
} from "../lib/scheduling.ts";
import { db } from "./db.ts";
import { cards } from "./schema.ts";

const DAY_SECONDS = 24 * 60 * 60;

/** Count the deck's cards by state, and by due date from `dayRange` on */
export async function getCardStats({
  deckId,
  dayRange,
}: {
  deckId: string;
  dayRange: DayRange;
}): Promise<CardStats> {
  const dueEnd = addDays(dayRange.end, STATS_DAYS - 1);
  // Days from the current one, where overdue cards count as today
  const day = sql<number>`max(0, ${getDaysSince({
    column: cards.due,
    start: addDays(dayRange.end, -1),
  })})`;
  const [stateRows, dueRows] = await db.batch([
    db
      .select({ state: cards.state, count: count() })
      .from(cards)
      .where(eq(cards.deckId, deckId))
      .groupBy(cards.state),
    db
      .select({ day, count: count() })
      .from(cards)
      .where(
        and(
          eq(cards.deckId, deckId),
          // A new card's due date only sets its order
          inArray(cards.state, [
            State.Learning,
            State.Review,
            State.Relearning,
          ]),
          lt(cards.due, dueEnd.toISOString()),
        ),
      )
      .groupBy(day),
  ]);

  const counts: ReviewCounts = { new: 0, learning: 0, review: 0 };
  for (const row of stateRows) {
    counts[getCountKey(row.state)] += row.count;
  }
  const due = Array.from({ length: STATS_DAYS }, () => 0);
  for (const row of dueRows) {
    due[row.day] = row.count;
  }
  return { counts, due };
}

/** Whole 24-hour steps from `start` to an ISO timestamp column, truncated toward zero */
function getDaysSince({
  column,
  start,
}: {
  column: typeof cards.due;
  start: Date;
}) {
  const startSeconds = Math.floor(start.getTime() / 1000);
  // Inlined, because D1 binds numbers as REAL, which would make the division
  // fractional
  return sql`(unixepoch(${column}) - ${sql.raw(String(startSeconds))}) / ${sql.raw(String(DAY_SECONDS))}`;
}

function addDays(time: Date, days: number) {
  return new Date(time.getTime() + days * DAY_SECONDS * 1000);
}
