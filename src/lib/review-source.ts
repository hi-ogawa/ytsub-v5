import type { InferRouterOutputs } from "@orpc/server";
import { type Grade, State } from "ts-fsrs";
import type { Router } from "../server/rpc.ts";

type RouterOutputs = InferRouterOutputs<Router>;
type ServerQueue = RouterOutputs["cards"]["getQueue"];

/** Cards left today in each of Anki's three queues */
export type ReviewCounts = ServerQueue["counts"];

/**
 * A card in the review queue, pointing at its bookmark in the local session.
 * Its video is missing when the bookmark is gone from the server.
 */
export type QueueCard = Pick<
  NonNullable<ServerQueue["card"]>,
  "id" | "bookmarkId" | "youtubeId" | "state"
>;

/** The next card, absent once today's queue is finished, with today's counts */
export type QueueResponse = { card?: QueueCard; counts: ReviewCounts };

export type DeckSummary = RouterOutputs["decks"]["listDecks"]["items"][number];

/**
 * The deck and card calls the review screens make. The server owns the queue,
 * so each call returns the next card and the counts instead of the client
 * scheduling anything.
 */
export interface ReviewSource {
  listDecks(): Promise<{ items: DeckSummary[] }>;
  getQueue(input: { deckId: string }): Promise<QueueResponse>;
  reviewCard(input: { id: string; rating: Grade }): Promise<QueueResponse>;
}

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
