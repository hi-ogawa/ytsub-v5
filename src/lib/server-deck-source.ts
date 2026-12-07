import { orpc } from "./rpc-client.ts";
import {
  type DeckSource,
  getTodayRange,
  type StatsSource,
  type StudySource,
} from "./scheduling.ts";

/**
 * The deck pages' calls to the server, which the web app and the extension
 * make through their own configuration of the RPC client
 */
export const serverDeckSource: DeckSource & StatsSource & StudySource = {
  listDecks: () => orpc.decks.listDecks.call({ dayRange: getTodayRange() }),
  createDeck: ({ name }) => orpc.decks.createDeck.call({ name }),
  getDeck: ({ id }) =>
    orpc.decks.getDeck.call({ id, dayRange: getTodayRange() }),
  updateDeck: (deck) => orpc.decks.updateDeck.call(deck),
  deleteDeck: ({ id }) => orpc.decks.deleteDeck.call({ id }),
  getStats: (input) => orpc.decks.getStats.call(input),
  getStudyQueue: ({ deckId }) =>
    orpc.cards.getStudyQueue.call({ deckId, dayRange: getTodayRange() }),
  rateCard: ({ id, rating }) =>
    orpc.cards.rateCard.call({ id, rating, dayRange: getTodayRange() }),
  undoRating: ({ id }) =>
    orpc.cards.undoRating.call({ id, dayRange: getTodayRange() }),
};
