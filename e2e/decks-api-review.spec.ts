import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { MINUTE_MS } from "../src/utils/date.ts";
import {
  addCards,
  createRangeFromNow,
  createTodayRange,
  getIntervalDays,
  getQueue,
  getServerReviewLogs,
  importBookmarks,
  importCards,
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

test("the queue's intervals are what each rating applies", async ({ rpc }) => {
  const dayRange = createTodayRange();
  // On a new card, Easy gives an interval that fuzz moves, and the others
  // follow the deck's steps
  for (const rating of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const deck = await rpc.decks.createDeck({ name: `Rating ${rating}` });
    await addCards(rpc, {
      deckId: deck.id,
      cards: [{ state: State.New }],
    });
    const { card } = await getQueue(rpc, { deckId: deck.id, dayRange });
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
  const bookmarkIds = await importBookmarks(rpc, 2);
  // Both cards were rated Good half an hour ago, and only the day differs
  const reviewedAt = new Date(Date.now() - 30 * MINUTE_MS).toISOString();
  const { created } = await rpc.cards.importCards({
    deckId: deck.id,
    dayStart: createTodayRange().start,
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: [{ rating: Rating.Good, reviewedAt }],
    })),
  });
  await rpc.cards.rateCard({
    id: created[0].id,
    rating: Rating.Good,
    dayRange: createTodayRange(),
  });
  // A day that started a quarter of an hour ago, after the first review
  await rpc.cards.rateCard({
    id: created[1].id,
    rating: Rating.Good,
    dayRange: createRangeFromNow({ startHours: -0.25, endHours: 23.75 }),
  });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(getIntervalDays(items[0])).toBe(2);
  // About 7 days, which fuzz moves
  expect(getIntervalDays(items[1])).toBeGreaterThanOrEqual(5);
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  rpc,
}) => {
  const dayRange = createTodayRange();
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
    const dayRange = createTodayRange();
    const deck = await rpc.decks.createDeck({ name: "Undo" });
    const [cardId] = await importCards(rpc, {
      deckId: deck.id,
      dayStart: dayRange.start,
      histories: [history],
    });
    const getState = async () => ({
      cards: (await rpc.cards.listCards({ deckId: deck.id })).items,
      logs: await getServerReviewLogs(cardId),
    });
    const before = await getState();
    expect(before.cards[0].state).toBe(state);
    const queue = await getQueue(rpc, { deckId: deck.id, dayRange });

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
  const dayRange = createTodayRange();
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const [reviewCardId, newCardId] = await importCards(rpc, {
    deckId: deck.id,
    dayStart: dayRange.start,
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
  const queue = await getQueue(rpc, { deckId: deck.id, dayRange });

  // New cards come before reviews
  expect(queue.card!.id).toBe(newCardId);
  expect(undone.card!.id).toBe(reviewCardId);
  expect(undone.counts).toEqual(queue.counts);
});

test("undo of a card without reviews isn't found", async ({ rpc }) => {
  const dayRange = createTodayRange();
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const [cardId] = await importCards(rpc, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: [[]],
  });
  await expect(
    rpc.cards.undoRating({ id: cardId, dayRange }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});
