import { expect, test } from "@playwright/test";
import { type Grade, Rating, State } from "ts-fsrs";
import { HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  createDeckWithCards,
  createRangeFromNow,
  createTodayRange,
  getQueue,
  importCards,
} from "./decks-helper.ts";
import { callApi, setServerCardState, setupDb, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ request }) => {
  await callApi(request, "auth/register", {
    username: `decks-${uid()}`,
    password: "testpassword",
  });
});

test("a card rated Again comes back within the learn-ahead limit", async ({
  request,
}) => {
  const dayRange = createTodayRange();
  const {
    deck,
    bookmarkIds: [bookmarkId],
    cardIds: [cardId],
  } = await createDeckWithCards(request, {
    name: "Again",
    cards: [{ state: State.New }],
  });

  const queue = await getQueue(request, { deckId: deck.id, dayRange });
  expect(queue.card.id).toBe(cardId);
  expect(queue.card.bookmarkId).toBe(bookmarkId);
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });

  const review = (rating: Grade) =>
    callApi(request, "cards/reviewCard", { id: cardId, rating, dayRange });

  // Again schedules the 1 minute step, and Good the 10 minute step, both
  // within the 20 minute learn-ahead limit, so the card comes back.
  const afterAgain = await review(Rating.Again);
  expect(afterAgain.card.id).toBe(cardId);
  expect(afterAgain.card.state).toBe(State.Learning);
  expect(afterAgain.counts).toEqual({ new: 0, learning: 1, review: 0 });
  const afterGood = await review(Rating.Good);
  expect(afterGood.card.id).toBe(cardId);
  expect(afterGood.counts).toEqual({ new: 0, learning: 1, review: 0 });

  // Good on the last step graduates the card to a review due in a day
  const graduated = await review(Rating.Good);
  expect(graduated.card).toBeUndefined();
  expect(graduated.counts).toEqual({ new: 0, learning: 0, review: 0 });
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items[0].state).toBe(State.Review);
  expect(items[0].reps).toBe(3);
});

test("the new card limit applies to the queue", async ({ request }) => {
  const { deck } = await createDeckWithCards(request, {
    name: "Limit",
    cards: [{ state: State.New }, { state: State.New }],
  });
  await callApi(request, "decks/updateDeck", {
    id: deck.id,
    options: { newPerDay: 1 },
  });
  const queue = await getQueue(request, { deckId: deck.id });
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });
});

test("counts follow the client's day", async ({ request }) => {
  const { deck, cardIds } = await createDeckWithCards(request, {
    name: "Day",
    cards: Array.from({ length: 25 }, () => ({ state: State.New })),
  });
  const getCounts = async (dayRange: { start: string; end: string }) =>
    (await getQueue(request, { deckId: deck.id, dayRange })).counts;

  // 25 new cards, capped at the daily limit of 20
  const today = createTodayRange();
  expect(await getCounts(today)).toEqual({ new: 20, learning: 0, review: 0 });

  // Start one card and graduate it to a review due in a day
  for (const rating of [Rating.Again, Rating.Good, Rating.Good]) {
    await callApi(request, "cards/reviewCard", {
      id: cardIds[0],
      rating,
      dayRange: today,
    });
  }
  expect(await getCounts(today)).toEqual({ new: 19, learning: 0, review: 0 });

  // In a day that starts after these reviews, the started card no longer
  // counts against the new card limit, and its review falls due before the
  // day ends
  const tomorrow = await getQueue(request, {
    deckId: deck.id,
    dayRange: createRangeFromNow({ startHours: 1, endHours: 25 }),
  });
  expect(tomorrow.counts).toEqual({ new: 20, learning: 0, review: 1 });
  // New cards come before reviews
  expect(tomorrow.card.state).toBe(State.New);
  // A day the client ends earlier, such as one shortened by daylight saving,
  // ends before the review is due
  expect(
    await getCounts(createRangeFromNow({ startHours: 1, endHours: 23 })),
  ).toEqual({
    new: 20,
    learning: 0,
    review: 0,
  });
});

test("cards whose bookmark is deleted leave the queue", async ({ request }) => {
  const { deck, bookmarkIds, cardIds } = await createDeckWithCards(request, {
    name: "Deleted",
    cards: [
      { state: State.Learning, due: -HOUR_MS },
      { state: State.Relearning, due: -HOUR_MS },
      { state: State.Review, due: -HOUR_MS },
      { state: State.New },
      { state: State.Review, due: -MINUTE_MS },
    ],
  });
  // Every card but the last loses its bookmark. Each would otherwise come
  // first, being due earlier or new.
  for (const bookmarkId of bookmarkIds.slice(0, 4)) {
    await callApi(request, "bookmarks/deleteBookmark", { id: bookmarkId });
  }

  const queue = await getQueue(request, { deckId: deck.id });
  expect(queue.card.id).toBe(cardIds[4]);
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 1 });
});

test("reviews due today come shuffled, after overdue ones, in an order that holds through the day", async ({
  request,
}) => {
  const dayRange = createTodayRange();
  const deck = await callApi(request, "decks/createDeck", { name: "Shuffle" });
  const cardIds = await importCards(request, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: Array.from({ length: 11 }, () => [Rating.Good, Rating.Good]),
  });
  // Today's cards are due a minute apart in the order they were learned, and
  // the last card learned is due yesterday
  const today = cardIds.slice(0, -1);
  const overdue = cardIds[today.length];
  for (const [i, cardId] of today.entries()) {
    await setServerCardState(cardId, {
      state: State.Review,
      due: new Date(Date.now() - (today.length - i) * MINUTE_MS).toISOString(),
    });
  }
  await setServerCardState(overdue, {
    state: State.Review,
    due: new Date(Date.now() - 30 * HOUR_MS).toISOString(),
  });
  const getTodayQueue = () => getQueue(request, { deckId: deck.id, dayRange });

  let queue = await getTodayQueue();
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 11 });
  const order: string[] = [];
  while (queue.card) {
    expect((await getTodayQueue()).card.id).toBe(queue.card.id);
    order.push(queue.card.id);
    // Good puts the card off past today
    queue = await callApi(request, "cards/reviewCard", {
      id: queue.card.id,
      rating: Rating.Good,
      dayRange,
    });
  }
  expect(order[0]).toBe(overdue);
  expect(order.slice(1).toSorted()).toEqual(today.toSorted());
  expect(order.slice(1)).not.toEqual(today);
});
