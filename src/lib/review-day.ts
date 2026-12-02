/** The hour a review day starts, as in Anki, so a late night counts as the day before */
const ROLLOVER_HOUR = 4;

/**
 * The local review day containing `now`, as the half-open range the server
 * takes. Both ends are computed in local time, because a day across a
 * daylight-saving change isn't 24 hours long.
 */
export function getReviewDay(now: Date): { start: string; end: string } {
  const start = new Date(now);
  start.setHours(ROLLOVER_HOUR, 0, 0, 0);
  if (start > now) {
    start.setDate(start.getDate() - 1);
  }
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
