import { authRouter } from "./resources/auth.ts";
import { bookmarksRouter } from "./resources/bookmarks.ts";
import { cardsRouter } from "./resources/cards.ts";
import { decksRouter } from "./resources/decks.ts";
import { pub } from "./resources/procedures.ts";
import { videosRouter } from "./resources/videos.ts";

export const router = pub.router({
  auth: authRouter,
  videos: videosRouter,
  bookmarks: bookmarksRouter,
  decks: decksRouter,
  cards: cardsRouter,
});

export type Router = typeof router;
