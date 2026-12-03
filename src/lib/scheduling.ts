import { State } from "ts-fsrs";

/** Cards left today in each of Anki's three queues */
export type ReviewCounts = { new: number; learning: number; review: number };

/** The count a card in this state belongs to, where relearning counts as learning */
export function getCountKey(state: State): keyof ReviewCounts {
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

/** The hour a review day starts, as in Anki, so a late night counts as the day before */
const ROLLOVER_HOUR = 4;

/**
 * The local review day containing `now`, as the half-open range the server
 * takes. Both ends are computed in local time, because a day across a
 * daylight-saving change isn't 24 hours long.
 */
export function getDayRange(now: Date): { start: string; end: string } {
  const start = new Date(now);
  start.setHours(ROLLOVER_HOUR, 0, 0, 0);
  if (start > now) {
    start.setDate(start.getDate() - 1);
  }
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
