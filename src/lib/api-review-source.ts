import { getReviewDay } from "./review-day.ts";
import type { ReviewSource } from "./review-source.ts";
import { orpc } from "./rpc-client.ts";

/** The review screens' calls on the server, each sent with the device's current day */
export const apiReviewSource: ReviewSource = {
  listDecks: () => orpc.decks.listDecks.call({ day: getReviewDay(new Date()) }),
  getQueue: ({ deckId }) =>
    orpc.cards.getQueue.call({ deckId, day: getReviewDay(new Date()) }),
  reviewCard: ({ id, rating }) =>
    orpc.cards.reviewCard.call({ id, rating, day: getReviewDay(new Date()) }),
};
