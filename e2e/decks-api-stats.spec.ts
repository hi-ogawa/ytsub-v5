import { expect, test } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  createDeckWithCards,
  createTodayRange,
  importBookmarks,
} from "./decks-helper.ts";
import { callApi, setupDb, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ request }) => {
  await callApi(request, "auth/register", {
    username: `decks-${uid()}`,
    password: "testpassword",
  });
});

test("card stats count cards by state and due day", async ({ request }) => {
  const dayRange = createTodayRange();
  // The day ends 23 hours from now
  const end = 23 * HOUR_MS;
  const { deck } = await createDeckWithCards(request, {
    name: "Stats",
    cards: [
      { state: State.Review, due: -40 * DAY_MS },
      { state: State.Learning, due: MINUTE_MS },
      { state: State.Relearning, due: end + MINUTE_MS },
      { state: State.Review, due: end + DAY_MS - MINUTE_MS },
      { state: State.Review, due: end + 29 * DAY_MS - MINUTE_MS },
      { state: State.Review, due: end + 29 * DAY_MS + MINUTE_MS },
      // New cards, though they were due at their creation
      { state: State.New },
      { state: State.New },
    ],
  });

  const stats = await callApi(request, "decks/getStats", {
    id: deck.id,
    dayRange,
  });
  expect(stats.cards.counts).toEqual({ new: 2, learning: 2, review: 4 });
  // The overdue card and the one in a minute are today, and the last card is
  // past the 30 days
  expect(stats.cards.due).toEqual([2, 2, ...Array(27).fill(0), 1]);
});

test("review stats count reviews by day and state, with retention", async ({
  request,
}) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Stats" });
  const [bookmarkId] = await importBookmarks(request, 1);
  const dayRange = createTodayRange();
  const start = Date.parse(dayRange.start);
  // One card, whose state before each review follows from the ones before it
  const reviews = [
    // Before the 30 days
    { rating: Rating.Easy, time: start - 29 * DAY_MS - MINUTE_MS },
    { rating: Rating.Good, time: start - 29 * DAY_MS + MINUTE_MS },
    { rating: Rating.Again, time: start - 10 * DAY_MS + MINUTE_MS },
    // Relearning counts as learning
    { rating: Rating.Good, time: start - 10 * DAY_MS + 11 * MINUTE_MS },
    { rating: Rating.Hard, time: start - MINUTE_MS },
    { rating: Rating.Good, time: start + MINUTE_MS },
  ];
  await callApi(request, "cards/importCards", {
    deckId: deck.id,
    dayStart: dayRange.start,
    items: [
      {
        bookmarkId,
        reviews: reviews.map(({ rating, time }) => ({
          rating,
          reviewedAt: new Date(time).toISOString(),
        })),
      },
    ],
  });
  // A new card started today
  const [newBookmarkId] = await importBookmarks(request, 1);
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [newBookmarkId],
  });
  await callApi(request, "cards/reviewCard", {
    id: created[0].id,
    rating: Rating.Again,
    dayRange,
  });

  const stats = await callApi(request, "decks/getStats", {
    id: deck.id,
    dayRange,
  });
  const expected = Array.from({ length: 30 }, () => ({
    new: 0,
    learning: 0,
    review: 0,
  }));
  expected[0].review = 1;
  expected[19] = { new: 0, learning: 1, review: 1 };
  expected[28].review = 1;
  expected[29] = { new: 1, learning: 0, review: 1 };
  expect(stats.reviews.days).toEqual(expected);
  // Only Again on a card in review counts as forgotten
  expect(stats.reviews.retention).toEqual({ remembered: 3, total: 4 });
});
