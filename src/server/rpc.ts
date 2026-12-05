import { pub } from "./lib/procedures.ts";
import { authRouter } from "./routes/auth.ts";
import { bookmarksRouter } from "./routes/bookmarks.ts";
import { cardsRouter } from "./routes/cards.ts";
import { decksRouter } from "./routes/decks.ts";
import { videosRouter } from "./routes/videos.ts";

export const router = pub.router({
  auth: authRouter,
  videos: videosRouter,
  bookmarks: bookmarksRouter,
  decks: decksRouter,
  cards: cardsRouter,
});

export type Router = typeof router;
