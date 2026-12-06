import { expect, test } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { MINUTE_MS } from "../src/utils/date.ts";
import {
  createDeckWithCards,
  createRangeFromNow,
  createTodayRange,
  getIntervalDays,
  getQueue,
  importBookmarks,
  importCards,
} from "./decks-helper.ts";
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

test("the queue's intervals are what each rating applies", async ({
  request,
}) => {
  const dayRange = createTodayRange();
  // On a new card, Easy gives an interval that fuzz moves, and the others
  // follow the deck's steps
  for (const rating of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const { deck } = await createDeckWithCards(request, {
      name: `Rating ${rating}`,
      cards: [{ state: State.New }],
    });
    const { card } = await getQueue(request, { deckId: deck.id, dayRange });
    await callApi(request, "cards/reviewCard", {
      id: card.id,
      rating,
      dayRange,
    });
    const { items } = await callApi(request, "cards/listCards", {
      deckId: deck.id,
    });
    expect(card.intervals[rating]).toBe(
      Date.parse(items[0].due) - Date.parse(items[0].lastReview),
    );
  }
});

test("a review counts days from the user's day start", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Today" });
  const bookmarkIds = await importBookmarks(request, 2);
  // Both cards were rated Good half an hour ago, and only the day differs
  const reviewedAt = new Date(Date.now() - 30 * MINUTE_MS).toISOString();
  const { created } = await callApi(request, "cards/importCards", {
    deckId: deck.id,
    dayStart: createTodayRange().start,
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: [{ rating: Rating.Good, reviewedAt }],
    })),
  });
  await callApi(request, "cards/reviewCard", {
    id: created[0].id,
    rating: Rating.Good,
    dayRange: createTodayRange(),
  });
  // A day that started a quarter of an hour ago, after the first review
  await callApi(request, "cards/reviewCard", {
    id: created[1].id,
    rating: Rating.Good,
    dayRange: createRangeFromNow({ startHours: -0.25, endHours: 23.75 }),
  });
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(getIntervalDays(items[0])).toBe(2);
  // About 7 days, which fuzz moves
  expect(getIntervalDays(items[1])).toBeGreaterThanOrEqual(5);
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  request,
}) => {
  const dayRange = createTodayRange();
  const {
    deck,
    cardIds: [cardId],
  } = await createDeckWithCards(request, {
    name: "Steps",
    cards: [{ state: State.New }],
  });
  // Again then Good leaves the card on the second of the default two steps
  for (const rating of [Rating.Again, Rating.Good]) {
    await callApi(request, "cards/reviewCard", {
      id: cardId,
      rating,
      dayRange,
    });
  }
  await callApi(request, "decks/updateDeck", {
    id: deck.id,
    options: { learningSteps: ["1m"] },
  });

  await callApi(request, "cards/reviewCard", {
    id: cardId,
    rating: Rating.Again,
    dayRange,
  });
  const { items } = await callApi(request, "cards/listCards", {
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
  test(`undo restores ${name}`, async ({ request }) => {
    const dayRange = createTodayRange();
    const deck = await callApi(request, "decks/createDeck", { name: "Undo" });
    const [cardId] = await importCards(request, {
      deckId: deck.id,
      dayStart: dayRange.start,
      histories: [history],
    });
    const getState = async () => ({
      cards: (await callApi(request, "cards/listCards", { deckId: deck.id }))
        .items,
      logs: await getServerReviewLogs(cardId),
    });
    const before = await getState();
    expect(before.cards[0].state).toBe(state);
    const queue = await getQueue(request, { deckId: deck.id, dayRange });

    await callApi(request, "cards/reviewCard", {
      id: cardId,
      rating,
      dayRange,
    });
    const undone = await callApi(request, "cards/undoReview", {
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
  request,
}) => {
  const dayRange = createTodayRange();
  const deck = await callApi(request, "decks/createDeck", { name: "Undo" });
  const [reviewCardId, newCardId] = await importCards(request, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: [[Rating.Good, Rating.Good], []],
  });

  await callApi(request, "cards/reviewCard", {
    id: reviewCardId,
    rating: Rating.Good,
    dayRange,
  });
  const undone = await callApi(request, "cards/undoReview", {
    id: reviewCardId,
    dayRange,
  });
  const queue = await getQueue(request, { deckId: deck.id, dayRange });

  // New cards come before reviews
  expect(queue.card.id).toBe(newCardId);
  expect(undone.card.id).toBe(reviewCardId);
  expect(undone.counts).toEqual(queue.counts);
});

test("undo of a card without reviews isn't found", async ({ request }) => {
  const dayRange = createTodayRange();
  const deck = await callApi(request, "decks/createDeck", { name: "Undo" });
  const [cardId] = await importCards(request, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: [[]],
  });
  await expect(
    callApi(request, "cards/undoReview", { id: cardId, dayRange }),
  ).rejects.toThrow("404");
});
