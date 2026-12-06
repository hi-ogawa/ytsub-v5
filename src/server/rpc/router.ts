import { authRouter } from "./auth.ts";
import { bookmarksRouter } from "./bookmarks.ts";
import { cardsRouter } from "./cards.ts";
import { decksRouter } from "./decks.ts";
import { pub } from "./procedures.ts";
import { videosRouter } from "./videos.ts";

export const router = pub.router({
  auth: authRouter,
  videos: videosRouter,
  bookmarks: bookmarksRouter,
  decks: decksRouter,
  cards: cardsRouter,
});

export type Router = typeof router;
