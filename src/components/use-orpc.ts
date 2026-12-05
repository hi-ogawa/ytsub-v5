import type { RouterClient } from "@orpc/server";
import type { RouterUtils } from "@orpc/tanstack-query";
import { createContext, useContext } from "react";
import { orpc } from "../lib/rpc-client.ts";
import type { Router } from "../server/rpc.ts";

/**
 * The routes components call through `useOrpc`, which `/_preview` fakes in
 * memory, so a route joins this list together with its fake
 */
export type PreviewableRouter = {
  decks: Pick<
    Router["decks"],
    "listDecks" | "createDeck" | "getDeck" | "updateDeck" | "deleteDeck"
  >;
  cards: Pick<Router["cards"], "getQueue" | "reviewCard" | "undoReview">;
};

export type OrpcUtils = RouterUtils<RouterClient<PreviewableRouter>>;

export const OrpcContext = createContext<OrpcUtils>(orpc);

export function useOrpc() {
  return useContext(OrpcContext);
}
