import type { ReviewSource } from "./review-source.ts";
import { orpc } from "./rpc-client.ts";

/** The hour a review day starts, as in Anki, so a late night counts as the day before */
const ROLLOVER_HOUR = 4;

/** The review screens' calls on the server, each sent with the device's current day */
export const apiReviewSource: ReviewSource = {
  listDecks: () => orpc.decks.listDecks.call({ day: getReviewDay(new Date()) }),
  getQueue: ({ deckId }) =>
    orpc.cards.getQueue.call({ deckId, day: getReviewDay(new Date()) }),
  reviewCard: ({ id, rating }) =>
    orpc.cards.reviewCard.call({ id, rating, day: getReviewDay(new Date()) }),
};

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
