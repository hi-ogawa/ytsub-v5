import { expect, test } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import type { CardListItem } from "../src/lib/scheduling.ts";
import { MINUTE_MS } from "../src/utils/date.ts";
import { getIntervalDays, importBookmarks } from "./decks-helper.ts";
import { callApi, getServerReviewLogs, setupDb, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ request }) => {
  await callApi(request, "auth/register", {
    username: `decks-${uid()}`,
    password: "testpassword",
  });
});

const SEOUL_DAY_START = new Date("2026-01-15T04:00:00+09:00").toISOString();

test("import cards with their review history", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Import" });
  const [reviewed, first, second, existing] = await importBookmarks(request, 4);
  await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [existing],
  });

  const start = new Date("2026-11-17T10:00:00.000Z").getTime();
  const at = (minutes: number) =>
    new Date(start + minutes * MINUTE_MS).toISOString();
  const day = 24 * 60;
  const result = await callApi(request, "cards/importCards", {
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    items: [
      { bookmarkId: first, reviews: [] },
      {
        bookmarkId: reviewed,
        // Out of order, replayed by time
        reviews: [
          { rating: Rating.Good, reviewedAt: at(11) },
          { rating: Rating.Again, reviewedAt: at(0) },
          { rating: Rating.Again, reviewedAt: at(2 * day) },
          { rating: Rating.Good, reviewedAt: at(1) },
        ],
      },
      { bookmarkId: second, reviews: [] },
      {
        bookmarkId: existing,
        reviews: [{ rating: Rating.Good, reviewedAt: at(0) }],
      },
    ],
  });
  expect(result.created.map((card: CardListItem) => card.bookmarkId)).toEqual([
    first,
    reviewed,
    second,
  ]);
  expect(result.skipped).toEqual([existing]);

  // New cards keep the input order
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items.map((card: CardListItem) => card.bookmarkId)).toEqual([
    existing,
    first,
    reviewed,
    second,
  ]);
  expect(items.map((card: CardListItem) => card.state)).toEqual([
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
    due: at(2 * day + 10),
    reps: 4,
    lapses: 1,
    lastReview: at(2 * day),
  });
  expect(await getServerReviewLogs(card.id)).toEqual([
    {
      rating: Rating.Again,
      reviewed_at: at(0),
      state: State.New,
      // The import time
      due: expect.any(String),
      state_after: State.Learning,
      due_after: at(1),
    },
    {
      rating: Rating.Good,
      reviewed_at: at(1),
      state: State.Learning,
      due: at(1),
      state_after: State.Learning,
      due_after: at(11),
    },
    {
      rating: Rating.Good,
      reviewed_at: at(11),
      state: State.Learning,
      due: at(11),
      state_after: State.Review,
      due_after: at(day + 11),
    },
    {
      rating: Rating.Again,
      reviewed_at: at(2 * day),
      state: State.Review,
      due: at(day + 11),
      state_after: State.Relearning,
      due_after: at(2 * day + 10),
    },
  ]);
  // The skipped card keeps its state without logs
  expect(items[0].reps).toBe(0);
  expect(await getServerReviewLogs(items[0].id)).toEqual([]);
});

test("import more cards and reviews than one statement's variables hold", async ({
  request,
}) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Large" });
  const bookmarkIds = await importBookmarks(request, 30);
  const start = Date.parse("2026-11-17T10:00:00.000Z");
  const reviews = Array.from({ length: 10 }, (_, i) => ({
    rating: Rating.Good,
    reviewedAt: new Date(start + i * MINUTE_MS).toISOString(),
  }));
  const result = await callApi(request, "cards/importCards", {
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    items: bookmarkIds.map((bookmarkId) => ({ bookmarkId, reviews })),
  });
  expect(result.created).toHaveLength(30);
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items).toHaveLength(30);
  expect(items.every((card: CardListItem) => card.reps === 10)).toBe(true);
});

test("imported reviews count days from the user's day start", async ({
  request,
}) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Seoul" });
  const [sameDay, nextDay] = await importBookmarks(request, 2);
  const toReviews = (times: string[]) =>
    times.map((reviewedAt) => ({
      rating: Rating.Good,
      reviewedAt: new Date(reviewedAt).toISOString(),
    }));
  await callApi(request, "cards/importCards", {
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    items: [
      {
        // One day in Seoul, across midnight UTC
        bookmarkId: sameDay,
        reviews: toReviews([
          "2026-01-10T08:50:00+09:00",
          "2026-01-10T09:05:00+09:00",
        ]),
      },
      {
        // Two days in Seoul, on one UTC date
        bookmarkId: nextDay,
        reviews: toReviews([
          "2026-01-10T10:00:00+09:00",
          "2026-01-11T07:00:00+09:00",
        ]),
      },
    ],
  });
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(getIntervalDays(items[0])).toBe(2);
  // About 7 days, which fuzz moves
  expect(getIntervalDays(items[1])).toBeGreaterThanOrEqual(5);
});
