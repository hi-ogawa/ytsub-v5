import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import { sum } from "../src/utils/math.ts";
import {
  addCards,
  addCardsWithHistory,
  createDayRange,
  createTimeHelper,
  registerUser,
  rpcTest as test,
} from "./helper.ts";

test.beforeEach(async ({ rpc }) => {
  await registerUser(rpc);
});

test("card stats count cards by state and due day", async ({ rpc }) => {
  const dayRange = createDayRange();
  // The day ends 23 hours from now
  const end = 23 * HOUR_MS;
  const deck = await rpc.decks.createDeck({ name: "Stats" });
  await addCards(rpc, {
    deckId: deck.id,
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

  const stats = await rpc.decks.getStats({
    id: deck.id,
    dayRange,
  });
  expect(stats.cards.counts).toEqual({ new: 2, learning: 2, review: 4 });
  // The overdue card and the one in a minute are today, and the last card is
  // past the 30 days
  expect(stats.cards.due).toEqual([2, 2, ...Array(27).fill(0), 1]);
});

test("card stats sum the daily load of cards in review", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Stats" });
  const dayRange = createDayRange();
  const time = createTimeHelper(dayRange.start);
  await addCardsWithHistory(rpc, {
    deckId: deck.id,
    dayStart: dayRange.start,
    cards: [
      {
        reviews: [{ rating: Rating.Easy, reviewedAt: time.add({ days: -20 }) }],
      },
      {
        reviews: [{ rating: Rating.Easy, reviewedAt: time.add({ days: -2 }) }],
      },
      // Relearning, which is left out
      {
        reviews: [
          { rating: Rating.Easy, reviewedAt: time.add({ days: -20 }) },
          { rating: Rating.Again, reviewedAt: time.add({ minutes: -1 }) },
        ],
      },
    ],
  });

  const { items } = await rpc.cards.listCards({ deckId: deck.id });
  const intervals = items
    .filter((card) => card.state === State.Review)
    .map((card) => card.scheduledDays);
  expect(intervals).toHaveLength(2);
  const stats = await rpc.decks.getStats({ id: deck.id, dayRange });
  expect(stats.cards.dailyLoad).toBeCloseTo(
    sum(intervals.map((days) => 1 / days)),
  );
});

test("review stats count reviews by day, by state and by rating, with retention", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Stats" });
  const dayRange = createDayRange();
  const time = createTimeHelper(dayRange.start);
  await addCardsWithHistory(rpc, {
    deckId: deck.id,
    dayStart: dayRange.start,
    cards: [
      {
        // One card, whose state before each review follows from the ones before it
        reviews: [
          // Before the 30 days
          {
            rating: Rating.Easy,
            reviewedAt: time.add({ days: -29, minutes: -1 }),
          },
          {
            rating: Rating.Good,
            reviewedAt: time.add({ days: -29, minutes: 1 }),
          },
          {
            rating: Rating.Again,
            reviewedAt: time.add({ days: -10, minutes: 1 }),
          },
          // Relearning counts as learning
          {
            rating: Rating.Good,
            reviewedAt: time.add({ days: -10, minutes: 11 }),
          },
          { rating: Rating.Hard, reviewedAt: time.add({ minutes: -1 }) },
          { rating: Rating.Good, reviewedAt: time.add({ minutes: 1 }) },
        ],
      },
    ],
  });
  // A new card started today
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ ratings: [Rating.Again] }],
  });

  const stats = await rpc.decks.getStats({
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
  const expectedRatings = Array.from({ length: 30 }, () => ({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  }));
  expectedRatings[0].good = 1;
  expectedRatings[19] = { again: 1, hard: 0, good: 1, easy: 0 };
  expectedRatings[28].hard = 1;
  expectedRatings[29] = { again: 1, hard: 0, good: 1, easy: 0 };
  expect(stats.reviews.ratings).toEqual(expectedRatings);
  // Only Again on a card in review counts as forgotten
  expect(stats.reviews.retention).toEqual({ remembered: 3, total: 4 });
});
