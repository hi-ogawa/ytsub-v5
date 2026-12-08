import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import {
  getReviewLogs,
  addBookmarks,
  createTimeHelper,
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

test("import cards with their review history", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Import" });
  const {
    bookmarkIds: [reviewed, first, second, existing],
  } = await addBookmarks(rpc, 4);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [existing],
  });

  const time = createTimeHelper("2026-01-10T04:00:00+09:00");
  const result = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: time.add(),
    items: [
      { bookmarkId: first, reviews: [] },
      {
        bookmarkId: reviewed,
        // Out of order, replayed by time
        reviews: [
          { rating: Rating.Good, reviewedAt: time.add({ minutes: 11 }) },
          { rating: Rating.Again, reviewedAt: time.add() },
          { rating: Rating.Again, reviewedAt: time.add({ days: 2 }) },
          { rating: Rating.Good, reviewedAt: time.add({ minutes: 1 }) },
        ],
      },
      { bookmarkId: second, reviews: [] },
      {
        bookmarkId: existing,
        reviews: [{ rating: Rating.Good, reviewedAt: time.add() }],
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
    due: time.add({ days: 2, minutes: 10 }),
    reps: 4,
    lapses: 1,
    lastReview: time.add({ days: 2 }),
  });
  expect(
    await getReviewLogs(rpc, { deckId: deck.id, cardId: card.id }),
  ).toMatchObject([
    {
      rating: Rating.Again,
      reviewedAt: time.add(),
      state: State.New,
      // The import time
      due: expect.any(String),
      stateAfter: State.Learning,
      dueAfter: time.add({ minutes: 1 }),
    },
    {
      rating: Rating.Good,
      reviewedAt: time.add({ minutes: 1 }),
      state: State.Learning,
      due: time.add({ minutes: 1 }),
      stateAfter: State.Learning,
      dueAfter: time.add({ minutes: 11 }),
    },
    {
      rating: Rating.Good,
      reviewedAt: time.add({ minutes: 11 }),
      state: State.Learning,
      due: time.add({ minutes: 11 }),
      stateAfter: State.Review,
      dueAfter: time.add({ days: 1, minutes: 11 }),
    },
    {
      rating: Rating.Again,
      reviewedAt: time.add({ days: 2 }),
      state: State.Review,
      due: time.add({ days: 1, minutes: 11 }),
      stateAfter: State.Relearning,
      dueAfter: time.add({ days: 2, minutes: 10 }),
    },
  ]);
  // The skipped card keeps its state without logs
  expect(items[0].reps).toBe(0);
  expect(
    await getReviewLogs(rpc, { deckId: deck.id, cardId: items[0].id }),
  ).toEqual([]);
});

test("import more cards and reviews than one statement's variables hold", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Large" });
  const { bookmarkIds } = await addBookmarks(rpc, 30);
  const time = createTimeHelper("2026-01-10T04:00:00+09:00");
  const result = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: time.add(),
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: Array.from({ length: 10 }, (_, i) => ({
        rating: Rating.Good,
        reviewedAt: time.add({ minutes: i }),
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
  const {
    bookmarkIds: [sameDay, nextDay],
  } = await addBookmarks(rpc, 2);
  await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: "2026-01-10T04:00:00+09:00",
    items: [
      {
        // One day in Seoul, across midnight UTC
        bookmarkId: sameDay,
        reviews: [
          { rating: Rating.Good, reviewedAt: "2026-01-10T08:50:00+09:00" },
          { rating: Rating.Good, reviewedAt: "2026-01-10T09:05:00+09:00" },
        ],
      },
      {
        // Two days in Seoul, on one UTC date
        bookmarkId: nextDay,
        reviews: [
          { rating: Rating.Good, reviewedAt: "2026-01-11T03:50:00+09:00" },
          { rating: Rating.Good, reviewedAt: "2026-01-11T04:05:00+09:00" },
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
