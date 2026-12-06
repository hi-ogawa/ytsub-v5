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

/** The user's day start, 04:00 in Seoul, to place reviews from */
const dayStart = createTime("2026-01-10T04:00:00+09:00");

/** A time as an ISO string, and times after it */
function createTime(iso: string) {
  const time = Date.parse(iso);
  return {
    iso: new Date(time).toISOString(),
    add: ({
      days = 0,
      hours = 0,
      minutes = 0,
    }: {
      days?: number;
      hours?: number;
      minutes?: number;
    }) =>
      new Date(
        time + days * DAY_MS + hours * HOUR_MS + minutes * MINUTE_MS,
      ).toISOString(),
  };
}

test("import cards with their review history", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Import" });
  const [reviewed, first, second, existing] = await addBookmarks(rpc, 4);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [existing],
  });

  const result = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: dayStart.iso,
    items: [
      { bookmarkId: first, reviews: [] },
      {
        bookmarkId: reviewed,
        // Out of order, replayed by time
        reviews: [
          { rating: Rating.Good, reviewedAt: dayStart.add({ minutes: 11 }) },
          { rating: Rating.Again, reviewedAt: dayStart.iso },
          { rating: Rating.Again, reviewedAt: dayStart.add({ days: 2 }) },
          { rating: Rating.Good, reviewedAt: dayStart.add({ minutes: 1 }) },
        ],
      },
      { bookmarkId: second, reviews: [] },
      {
        bookmarkId: existing,
        reviews: [{ rating: Rating.Good, reviewedAt: dayStart.iso }],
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
    due: dayStart.add({ days: 2, minutes: 10 }),
    reps: 4,
    lapses: 1,
    lastReview: dayStart.add({ days: 2 }),
  });
  expect(await getServerReviewLogs(card.id)).toEqual([
    {
      rating: Rating.Again,
      reviewed_at: dayStart.iso,
      state: State.New,
      // The import time
      due: expect.any(String),
      state_after: State.Learning,
      due_after: dayStart.add({ minutes: 1 }),
    },
    {
      rating: Rating.Good,
      reviewed_at: dayStart.add({ minutes: 1 }),
      state: State.Learning,
      due: dayStart.add({ minutes: 1 }),
      state_after: State.Learning,
      due_after: dayStart.add({ minutes: 11 }),
    },
    {
      rating: Rating.Good,
      reviewed_at: dayStart.add({ minutes: 11 }),
      state: State.Learning,
      due: dayStart.add({ minutes: 11 }),
      state_after: State.Review,
      due_after: dayStart.add({ days: 1, minutes: 11 }),
    },
    {
      rating: Rating.Again,
      reviewed_at: dayStart.add({ days: 2 }),
      state: State.Review,
      due: dayStart.add({ days: 1, minutes: 11 }),
      state_after: State.Relearning,
      due_after: dayStart.add({ days: 2, minutes: 10 }),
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
    dayStart: dayStart.iso,
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: Array.from({ length: 10 }, (_, i) => ({
        rating: Rating.Good,
        reviewedAt: dayStart.add({ minutes: i }),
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
    dayStart: dayStart.iso,
    items: [
      {
        // One day in Seoul, around midnight UTC at 09:00 in Seoul
        bookmarkId: sameDay,
        reviews: [
          {
            rating: Rating.Good,
            reviewedAt: dayStart.add({ hours: 5, minutes: -10 }),
          },
          {
            rating: Rating.Good,
            reviewedAt: dayStart.add({ hours: 5, minutes: 5 }),
          },
        ],
      },
      {
        // Two days in Seoul, around the next day's start on one UTC date
        bookmarkId: nextDay,
        reviews: [
          {
            rating: Rating.Good,
            reviewedAt: dayStart.add({ days: 1, minutes: -10 }),
          },
          {
            rating: Rating.Good,
            reviewedAt: dayStart.add({ days: 1, minutes: 5 }),
          },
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
