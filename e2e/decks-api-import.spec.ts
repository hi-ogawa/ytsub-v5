import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  getServerReviewLogs,
  addBookmarks,
  rpcTest as test,
  setupDb,
  uid,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ rpc }) => {
  await rpc.auth.register({
    username: `decks-${uid()}`,
    password: "testpassword",
  });
});

/** The user's day starts at 04:00 in Seoul */
const DAY_START = Date.parse("2026-01-10T04:00:00+09:00");

/** The time `offset` milliseconds after the first day's start */
const at = (offset: number) => new Date(DAY_START + offset).toISOString();

test("import cards with their review history", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Import" });
  const [reviewed, first, second, existing] = await addBookmarks(rpc, 4);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [existing],
  });

  const result = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: at(0),
    items: [
      { bookmarkId: first, reviews: [] },
      {
        bookmarkId: reviewed,
        // Out of order, replayed by time
        reviews: [
          { rating: Rating.Good, reviewedAt: at(11 * MINUTE_MS) },
          { rating: Rating.Again, reviewedAt: at(0) },
          { rating: Rating.Again, reviewedAt: at(2 * DAY_MS) },
          { rating: Rating.Good, reviewedAt: at(MINUTE_MS) },
        ],
      },
      { bookmarkId: second, reviews: [] },
      {
        bookmarkId: existing,
        reviews: [{ rating: Rating.Good, reviewedAt: at(0) }],
      },
    ],
  });
  expect(result.created.map((card) => card.bookmarkId)).toEqual([
    first,
    reviewed,
    second,
  ]);
  expect(result.skipped).toEqual([existing]);

  // New cards keep the input order
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items.map((card) => card.bookmarkId)).toEqual([
    existing,
    first,
    reviewed,
    second,
  ]);
  expect(items.map((card) => card.state)).toEqual([
    State.New,
    State.New,
    State.Relearning,
    State.New,
  ]);

  // Again and Good go through the deck's 1 and 10 minute steps, Good on the
  // last step graduates the card to a review a day later, and Again on that
  // review starts the 10 minute relearning step
  const card = items[2];
  expect(card).toMatchObject({
    due: at(2 * DAY_MS + 10 * MINUTE_MS),
    reps: 4,
    lapses: 1,
    lastReview: at(2 * DAY_MS),
  });
  expect(await getServerReviewLogs(card.id)).toEqual([
    {
      rating: Rating.Again,
      reviewed_at: at(0),
      state: State.New,
      // The import time
      due: expect.any(String),
      state_after: State.Learning,
      due_after: at(MINUTE_MS),
    },
    {
      rating: Rating.Good,
      reviewed_at: at(MINUTE_MS),
      state: State.Learning,
      due: at(MINUTE_MS),
      state_after: State.Learning,
      due_after: at(11 * MINUTE_MS),
    },
    {
      rating: Rating.Good,
      reviewed_at: at(11 * MINUTE_MS),
      state: State.Learning,
      due: at(11 * MINUTE_MS),
      state_after: State.Review,
      due_after: at(DAY_MS + 11 * MINUTE_MS),
    },
    {
      rating: Rating.Again,
      reviewed_at: at(2 * DAY_MS),
      state: State.Review,
      due: at(DAY_MS + 11 * MINUTE_MS),
      state_after: State.Relearning,
      due_after: at(2 * DAY_MS + 10 * MINUTE_MS),
    },
  ]);
  // The skipped card keeps its state without logs
  expect(items[0].reps).toBe(0);
  expect(await getServerReviewLogs(items[0].id)).toEqual([]);
});

test("import more cards and reviews than one statement's variables hold", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Large" });
  const bookmarkIds = await addBookmarks(rpc, 30);
  const result = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: at(0),
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: Array.from({ length: 10 }, (_, i) => ({
        rating: Rating.Good,
        reviewedAt: at(i * MINUTE_MS),
      })),
    })),
  });
  expect(result.created).toHaveLength(30);
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items).toHaveLength(30);
  expect(items.every((card) => card.reps === 10)).toBe(true);
});

test("imported reviews count days from the user's day start", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Seoul" });
  const [sameDay, nextDay] = await addBookmarks(rpc, 2);
  await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: at(0),
    items: [
      {
        // One day in Seoul, around midnight UTC at 09:00 in Seoul
        bookmarkId: sameDay,
        reviews: [
          { rating: Rating.Good, reviewedAt: at(5 * HOUR_MS - 10 * MINUTE_MS) },
          { rating: Rating.Good, reviewedAt: at(5 * HOUR_MS + 5 * MINUTE_MS) },
        ],
      },
      {
        // Two days in Seoul, around the next day's start on one UTC date
        bookmarkId: nextDay,
        reviews: [
          { rating: Rating.Good, reviewedAt: at(DAY_MS - 10 * MINUTE_MS) },
          { rating: Rating.Good, reviewedAt: at(DAY_MS + 5 * MINUTE_MS) },
        ],
      },
    ],
  });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items[0].scheduledDays).toBe(2);
  // About 7 days, which fuzz moves
  expect(items[1].scheduledDays).toBeGreaterThanOrEqual(5);
});
