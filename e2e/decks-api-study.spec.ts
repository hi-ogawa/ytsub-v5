import { expect } from "@playwright/test";
import { type Grade, Rating, State } from "ts-fsrs";
import { HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  addBookmarks,
  addCards,
  addReviewedCards,
  createDayRange,
  getServerReviewLogs,
  getStudyQueue,
  rpcTest as test,
  setServerCardState,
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

test("a card rated Again comes back within the learn-ahead limit", async ({
  rpc,
}) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Again" });
  const {
    bookmarkIds: [bookmarkId],
    cardIds: [cardId],
  } = await addCards(rpc, {
    deckId: deck.id,
    cards: [{ state: State.New }],
  });

  const queue = await getStudyQueue(rpc, { deckId: deck.id, dayRange });
  expect(queue.card!.id).toBe(cardId);
  expect(queue.card!.bookmarkId).toBe(bookmarkId);
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });

  const review = (rating: Grade) =>
    rpc.cards.rateCard({ id: cardId, rating, dayRange });

  // Again schedules the 1 minute step, and Good the 10 minute step, both
  // within the 20 minute learn-ahead limit, so the card comes back.
  const afterAgain = await review(Rating.Again);
  expect(afterAgain.card!.id).toBe(cardId);
  expect(afterAgain.card!.state).toBe(State.Learning);
  expect(afterAgain.counts).toEqual({ new: 0, learning: 1, review: 0 });
  const afterGood = await review(Rating.Good);
  expect(afterGood.card!.id).toBe(cardId);
  expect(afterGood.counts).toEqual({ new: 0, learning: 1, review: 0 });

  // Good on the last step graduates the card to a review due in a day
  const graduated = await review(Rating.Good);
  expect(graduated.card).toBeUndefined();
  expect(graduated.counts).toEqual({ new: 0, learning: 0, review: 0 });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items[0].state).toBe(State.Review);
  expect(items[0].reps).toBe(3);
});

test("the new card limit applies to the queue", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Limit" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ state: State.New }, { state: State.New }],
  });
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { newPerDay: 1 },
  });
  const queue = await getStudyQueue(rpc, { deckId: deck.id });
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });
});

test("counts follow the client's day", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Day" });
  const { cardIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 25 }, () => ({ state: State.New })),
  });
  const getCounts = async (dayRange: { start: string; end: string }) =>
    (await getStudyQueue(rpc, { deckId: deck.id, dayRange })).counts;

  // 25 new cards, capped at the daily limit of 20
  const today = createDayRange();
  expect(await getCounts(today)).toEqual({ new: 20, learning: 0, review: 0 });

  // Start one card and graduate it to a review due in a day
  for (const rating of [Rating.Again, Rating.Good, Rating.Good]) {
    await rpc.cards.rateCard({
      id: cardIds[0],
      rating,
      dayRange: today,
    });
  }
  expect(await getCounts(today)).toEqual({ new: 19, learning: 0, review: 0 });

  // In a day that starts after these reviews, the started card no longer
  // counts against the new card limit, and its review falls due before the
  // day ends
  const tomorrow = await getStudyQueue(rpc, {
    deckId: deck.id,
    dayRange: createDayRange({ startHours: 1, endHours: 25 }),
  });
  expect(tomorrow.counts).toEqual({ new: 20, learning: 0, review: 1 });
  // New cards come before reviews
  expect(tomorrow.card!.state).toBe(State.New);
  // A day the client ends earlier, such as one shortened by daylight saving,
  // ends before the review is due
  expect(
    await getCounts(createDayRange({ startHours: 1, endHours: 23 })),
  ).toEqual({
    new: 20,
    learning: 0,
    review: 0,
  });
});

test("cards whose bookmark is deleted leave the queue", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Deleted" });
  const { bookmarkIds, cardIds } = await addCards(rpc, {
    deckId: deck.id,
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
    await rpc.bookmarks.deleteBookmark({ id: bookmarkId });
  }

  const queue = await getStudyQueue(rpc, { deckId: deck.id });
  expect(queue.card!.id).toBe(cardIds[4]);
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 1 });
});

test("reviews due today come shuffled, after overdue ones, in an order that holds through the day", async ({
  rpc,
}) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Shuffle" });
  const cardIds = await addReviewedCards(rpc, {
    deckId: deck.id,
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
  const getTodayQueue = () => getStudyQueue(rpc, { deckId: deck.id, dayRange });

  let queue = await getTodayQueue();
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 11 });
  const order: string[] = [];
  while (queue.card) {
    expect((await getTodayQueue()).card!.id).toBe(queue.card!.id);
    order.push(queue.card!.id);
    // Good puts the card off past today
    queue = await rpc.cards.rateCard({
      id: queue.card!.id,
      rating: Rating.Good,
      dayRange,
    });
  }
  expect(order[0]).toBe(overdue);
  expect(order.slice(1).toSorted()).toEqual(today.toSorted());
  expect(order.slice(1)).not.toEqual(today);
});

test("the queue's intervals are what each rating applies", async ({ rpc }) => {
  const dayRange = createDayRange();
  // On a new card, Easy gives an interval that fuzz moves, and the others
  // follow the deck's steps
  for (const rating of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const deck = await rpc.decks.createDeck({ name: `Rating ${rating}` });
    await addCards(rpc, {
      deckId: deck.id,
      cards: [{ state: State.New }],
    });
    const { card } = await getStudyQueue(rpc, { deckId: deck.id, dayRange });
    await rpc.cards.rateCard({
      id: card!.id,
      rating,
      dayRange,
    });
    const { items } = await rpc.cards.listCards({
      deckId: deck.id,
    });
    expect(card!.intervals[rating]).toBe(
      Date.parse(items[0].due) - Date.parse(items[0].lastReview!),
    );
  }
});

test("a review counts days from the user's day start", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Today" });
  const bookmarkIds = await addBookmarks(rpc, 2);
  // Both cards were rated Good half an hour ago, and only the day differs
  const reviewedAt = new Date(Date.now() - 30 * MINUTE_MS).toISOString();
  const { created } = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: createDayRange().start,
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: [{ rating: Rating.Good, reviewedAt }],
    })),
  });
  await rpc.cards.rateCard({
    id: created[0].id,
    rating: Rating.Good,
    dayRange: createDayRange(),
  });
  // A day that started a quarter of an hour ago, after the first review
  await rpc.cards.rateCard({
    id: created[1].id,
    rating: Rating.Good,
    dayRange: createDayRange({ startHours: -0.25, endHours: 23.75 }),
  });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items[0].scheduledDays).toBe(2);
  // About 7 days, which fuzz moves
  expect(items[1].scheduledDays).toBeGreaterThanOrEqual(5);
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  rpc,
}) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Steps" });
  const {
    cardIds: [cardId],
  } = await addCards(rpc, {
    deckId: deck.id,
    cards: [{ state: State.New }],
  });
  // Again then Good leaves the card on the second of the default two steps
  for (const rating of [Rating.Again, Rating.Good]) {
    await rpc.cards.rateCard({
      id: cardId,
      rating,
      dayRange,
    });
  }
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { learningSteps: ["1m"] },
  });

  await rpc.cards.rateCard({
    id: cardId,
    rating: Rating.Again,
    dayRange,
  });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items[0].state).toBe(State.Learning);
});

/** Ratings imported a day apart from 10 days ago, which leave the card in `state` */
const UNDO_CASES = [
  {
    name: "a new card rated Good",
    history: [],
    state: State.New,
    rating: Rating.Good,
  },
  {
    name: "a review rated Again",
    history: [Rating.Good, Rating.Good],
    state: State.Review,
    rating: Rating.Again,
  },
  {
    name: "a review rated Good",
    history: [Rating.Good, Rating.Good],
    state: State.Review,
    rating: Rating.Good,
  },
  {
    name: "a relearning card rated Again",
    history: [Rating.Good, Rating.Good, Rating.Again],
    state: State.Relearning,
    rating: Rating.Again,
  },
];

for (const { name, history, state, rating } of UNDO_CASES) {
  test(`undo restores ${name}`, async ({ rpc }) => {
    const dayRange = createDayRange();
    const deck = await rpc.decks.createDeck({ name: "Undo" });
    const [cardId] = await addReviewedCards(rpc, {
      deckId: deck.id,
      histories: [history],
    });
    const getState = async () => ({
      cards: (await rpc.cards.listCards({ deckId: deck.id })).items,
      logs: await getServerReviewLogs(cardId),
    });
    const before = await getState();
    expect(before.cards[0].state).toBe(state);
    const queue = await getStudyQueue(rpc, { deckId: deck.id, dayRange });

    await rpc.cards.rateCard({
      id: cardId,
      rating,
      dayRange,
    });
    const undone = await rpc.cards.undoRating({
      id: cardId,
      dayRange,
    });

    expect(await getState()).toEqual(before);
    expect(undone).toEqual({
      ...queue,
      card: { ...queue.card, intervals: expect.any(Object) },
    });
  });
}

test("undo returns the undone card, not the queue's next one", async ({
  rpc,
}) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const [reviewCardId, newCardId] = await addReviewedCards(rpc, {
    deckId: deck.id,
    histories: [[Rating.Good, Rating.Good], []],
  });

  await rpc.cards.rateCard({
    id: reviewCardId,
    rating: Rating.Good,
    dayRange,
  });
  const undone = await rpc.cards.undoRating({
    id: reviewCardId,
    dayRange,
  });
  const queue = await getStudyQueue(rpc, { deckId: deck.id, dayRange });

  // New cards come before reviews
  expect(queue.card!.id).toBe(newCardId);
  expect(undone.card!.id).toBe(reviewCardId);
  expect(undone.counts).toEqual(queue.counts);
});

test("undo of a card without reviews isn't found", async ({ rpc }) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const [cardId] = await addReviewedCards(rpc, {
    deckId: deck.id,
    histories: [[]],
  });
  await expect(
    rpc.cards.undoRating({ id: cardId, dayRange }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});
