import { type APIRequestContext, expect, test } from "@playwright/test";
import { type Grade, Rating, State } from "ts-fsrs";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  callApi,
  DEFAULT_TRACK_FIELDS,
  getServerReviewLogs,
  setServerCardState,
  setupDb,
  uid,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ request }) => {
  await callApi(request, "auth/register", {
    username: `decks-${uid()}`,
    password: "testpassword",
  });
});

/** Import a video with one bookmark per caption row and return the bookmark ids */
async function importBookmarks(
  request: APIRequestContext,
  count: number,
): Promise<string[]> {
  const ids = Array.from({ length: count }, () => crypto.randomUUID());
  await callApi(request, "videos/importVideo", {
    video: { youtubeId: `cards-${uid()}`, title: "V", ...DEFAULT_TRACK_FIELDS },
    captions: ids.map((_, i) => ({
      idx: i,
      begin: i,
      end: i + 1,
      text1: `단어${i}`,
      text2: `word${i}`,
    })),
    bookmarks: ids.map((id, i) => ({ id, text: `단어${i}`, captionIdx: i })),
  });
  return ids;
}

/** Import one card per history of ratings, made a day apart from 10 days ago, and return the card ids */
async function importCards(
  request: APIRequestContext,
  {
    deckId,
    dayStart,
    histories,
  }: { deckId: string; dayStart: string; histories: Grade[][] },
): Promise<string[]> {
  const bookmarkIds = await importBookmarks(request, histories.length);
  const start = Date.now() - 10 * DAY_MS;
  const { created } = await callApi(request, "cards/importCards", {
    deckId,
    dayStart,
    items: histories.map((ratings, i) => ({
      bookmarkId: bookmarkIds[i],
      reviews: ratings.map((rating, day) => ({
        rating,
        reviewedAt: new Date(start + day * DAY_MS).toISOString(),
      })),
    })),
  });
  return created.map((card: { id: string }) => card.id);
}

const SEOUL_DAY_START = new Date("2026-01-15T04:00:00+09:00").toISOString();

/** The days from a card's last review to its due time */
const getIntervalDays = (card: { due: string; lastReview: string }) =>
  (Date.parse(card.due) - Date.parse(card.lastReview)) / DAY_MS;

/** A range between two times relative to now, in hours */
const createRangeFromNow = ({
  startHours,
  endHours,
}: {
  startHours: number;
  endHours: number;
}) => {
  const toTime = (hours: number) =>
    new Date(Date.now() + hours * HOUR_MS).toISOString();
  return { start: toTime(startHours), end: toTime(endHours) };
};

test("create, list, and delete decks and cards", async ({ request }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  expect(deck.id).toMatch(/^[0-9a-f-]{36}$/);
  const other = await callApi(request, "decks/createDeck", { name: "Other" });

  const bookmarkIds = await importBookmarks(request, 3);
  const created = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(0, 2),
  });
  expect(created.created.map((c: any) => c.bookmarkId)).toEqual(
    bookmarkIds.slice(0, 2),
  );
  expect(created.skipped).toEqual([]);

  // A bookmark that already has a card in the deck is skipped
  const again = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(1),
  });
  expect(again.created.map((c: any) => c.bookmarkId)).toEqual([bookmarkIds[2]]);
  expect(again.skipped).toEqual([bookmarkIds[1]]);

  // Bookmarks must belong to the user
  await expect(
    callApi(request, "cards/createCards", {
      deckId: deck.id,
      bookmarkIds: [crypto.randomUUID()],
    }),
  ).rejects.toThrow("404");

  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items.map((c: any) => c.bookmarkId)).toEqual(bookmarkIds);
  expect(items[0].videoId).toBeGreaterThan(0);
  expect(items[0].youtubeId).toMatch(/^cards-/);
  expect(items[0].state).toBe(State.New);

  const decks = await callApi(request, "decks/listDecks", { dayRange });
  expect(decks.items).toEqual([
    {
      id: deck.id,
      name: "Korean",
      counts: { new: 3, learning: 0, review: 0 },
    },
    {
      id: other.id,
      name: "Other",
      counts: { new: 0, learning: 0, review: 0 },
    },
  ]);

  await callApi(request, "cards/deleteCard", {
    id: items[0].id,
  });
  const afterDelete = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(afterDelete.items).toHaveLength(2);

  // Deleting a deck deletes its cards and their review logs
  await callApi(request, "cards/rateCard", {
    id: afterDelete.items[0].id,
    rating: Rating.Good,
    dayRange,
  });
  await callApi(request, "decks/deleteDeck", { id: deck.id });
  await callApi(request, "decks/deleteDeck", { id: other.id });
  expect(
    (await callApi(request, "decks/listDecks", { dayRange })).items,
  ).toEqual([]);
  await expect(
    callApi(request, "cards/listCards", { deckId: deck.id }),
  ).rejects.toThrow("404");
});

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
  expect(result.created.map((c: any) => c.bookmarkId)).toEqual([
    first,
    reviewed,
    second,
  ]);
  expect(result.skipped).toEqual([existing]);

  // New cards keep the input order
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items.map((c: any) => c.bookmarkId)).toEqual([
    existing,
    first,
    reviewed,
    second,
  ]);
  expect(items.map((c: any) => c.state)).toEqual([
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
  expect(items.every((c: any) => c.reps === 10)).toBe(true);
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

test("a review counts days from the user's day start", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Today" });
  const bookmarkIds = await importBookmarks(request, 2);
  // Both cards were rated Good half an hour ago, and only the day differs
  const reviewedAt = new Date(Date.now() - 30 * MINUTE_MS).toISOString();
  const { created } = await callApi(request, "cards/importCards", {
    deckId: deck.id,
    dayStart: createRangeFromNow({ startHours: -1, endHours: 23 }).start,
    items: bookmarkIds.map((bookmarkId) => ({
      bookmarkId,
      reviews: [{ rating: Rating.Good, reviewedAt }],
    })),
  });
  await callApi(request, "cards/rateCard", {
    id: created[0].id,
    rating: Rating.Good,
    dayRange: createRangeFromNow({ startHours: -1, endHours: 23 }),
  });
  // A day that started a quarter of an hour ago, after the first review
  await callApi(request, "cards/rateCard", {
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

test("get and update deck options", async ({ request }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  expect(
    await callApi(request, "decks/getDeck", { id: deck.id, dayRange }),
  ).toEqual({
    id: deck.id,
    name: "Korean",
    counts: { new: 0, learning: 0, review: 0 },
    options: {
      newPerDay: 20,
      reviewsPerDay: 200,
      learningSteps: ["1m", "10m"],
      relearningSteps: ["10m"],
      desiredRetention: 0.9,
      reviewCardOrder: "dueDayRandom",
    },
  });

  // Each field is optional, and the others keep their values
  await callApi(request, "decks/updateDeck", { id: deck.id, name: "한국어" });
  await callApi(request, "decks/updateDeck", {
    id: deck.id,
    options: { newPerDay: 1, learningSteps: ["5m"], reviewCardOrder: "due" },
  });
  expect(
    await callApi(request, "decks/getDeck", { id: deck.id, dayRange }),
  ).toEqual({
    id: deck.id,
    name: "한국어",
    counts: { new: 0, learning: 0, review: 0 },
    options: {
      newPerDay: 1,
      reviewsPerDay: 200,
      learningSteps: ["5m"],
      relearningSteps: ["10m"],
      desiredRetention: 0.9,
      reviewCardOrder: "due",
    },
  });

  await expect(
    callApi(request, "decks/updateDeck", {
      id: deck.id,
      options: { learningSteps: ["5 minutes"] },
    }),
  ).rejects.toThrow("400");

  // The new card limit applies to the queue
  const bookmarkIds = await importBookmarks(request, 2);
  await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  const queue = await callApi(request, "cards/getStudyQueue", {
    deckId: deck.id,
    dayRange: createRangeFromNow({ startHours: -1, endHours: 23 }),
  });
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });
});

test("a card rated Again comes back within the learn-ahead limit", async ({
  request,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Again" });
  const [bookmarkId] = await importBookmarks(request, 1);
  const {
    created: [{ id: cardId }],
  } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });

  const queue = await callApi(request, "cards/getStudyQueue", {
    deckId: deck.id,
    dayRange,
  });
  expect(queue.card.id).toBe(cardId);
  expect(queue.card.bookmarkId).toBe(bookmarkId);
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });

  const review = (rating: Grade) =>
    callApi(request, "cards/rateCard", { id: cardId, rating, dayRange });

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
    const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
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
    const queue = await callApi(request, "cards/getStudyQueue", {
      deckId: deck.id,
      dayRange,
    });

    await callApi(request, "cards/rateCard", {
      id: cardId,
      rating,
      dayRange,
    });
    const undone = await callApi(request, "cards/undoRating", {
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
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Undo" });
  const [reviewCardId, newCardId] = await importCards(request, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: [[Rating.Good, Rating.Good], []],
  });

  await callApi(request, "cards/rateCard", {
    id: reviewCardId,
    rating: Rating.Good,
    dayRange,
  });
  const undone = await callApi(request, "cards/undoRating", {
    id: reviewCardId,
    dayRange,
  });
  const queue = await callApi(request, "cards/getStudyQueue", {
    deckId: deck.id,
    dayRange,
  });

  // New cards come before reviews
  expect(queue.card.id).toBe(newCardId);
  expect(undone.card.id).toBe(reviewCardId);
  expect(undone.counts).toEqual(queue.counts);
});

test("cards whose bookmark is deleted leave the queue", async ({ request }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Deleted" });
  const bookmarkIds = await importBookmarks(request, 5);
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  const [learning, relearning, review, , kept] = created.map(
    (card: { id: string }) => card.id,
  );
  // The cards to delete are due before the kept one, so each would come first
  const hourAgo = new Date(Date.now() - HOUR_MS).toISOString();
  const minuteAgo = new Date(Date.now() - MINUTE_MS).toISOString();
  await setServerCardState(learning, { state: State.Learning, due: hourAgo });
  await setServerCardState(relearning, {
    state: State.Relearning,
    due: hourAgo,
  });
  await setServerCardState(review, { state: State.Review, due: hourAgo });
  await setServerCardState(kept, { state: State.Review, due: minuteAgo });
  for (const bookmarkId of bookmarkIds.slice(0, 4)) {
    await callApi(request, "bookmarks/deleteBookmark", { id: bookmarkId });
  }

  const queue = await callApi(request, "cards/getStudyQueue", {
    deckId: deck.id,
    dayRange,
  });
  expect(queue.card.id).toBe(kept);
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 1 });
});

test("reviews due today come shuffled, after overdue ones, in an order that holds through the day", async ({
  request,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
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
  const getStudyQueue = () =>
    callApi(request, "cards/getStudyQueue", { deckId: deck.id, dayRange });

  let queue = await getStudyQueue();
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 11 });
  const order: string[] = [];
  while (queue.card) {
    expect((await getStudyQueue()).card.id).toBe(queue.card.id);
    order.push(queue.card.id);
    // Good puts the card off past today
    queue = await callApi(request, "cards/rateCard", {
      id: queue.card.id,
      rating: Rating.Good,
      dayRange,
    });
  }
  expect(order[0]).toBe(overdue);
  expect(order.slice(1).toSorted()).toEqual(today.toSorted());
  expect(order.slice(1)).not.toEqual(today);
});

test("a deck with the due order reviews cards by their exact due time", async ({
  request,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Due" });
  await callApi(request, "decks/updateDeck", {
    id: deck.id,
    options: { reviewCardOrder: "due" },
  });
  const cardIds = await importCards(request, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: Array.from({ length: 10 }, () => [Rating.Good, Rating.Good]),
  });
  // The cards are due a minute apart in the order they were learned
  for (const [i, cardId] of cardIds.entries()) {
    await setServerCardState(cardId, {
      state: State.Review,
      due: new Date(
        Date.now() - (cardIds.length - i) * MINUTE_MS,
      ).toISOString(),
    });
  }

  let queue = await callApi(request, "cards/getStudyQueue", {
    deckId: deck.id,
    dayRange,
  });
  const order: string[] = [];
  while (queue.card) {
    order.push(queue.card.id);
    queue = await callApi(request, "cards/rateCard", {
      id: queue.card.id,
      rating: Rating.Good,
      dayRange,
    });
  }
  expect(order).toEqual(cardIds);
});

test("undo of a card without reviews isn't found", async ({ request }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Undo" });
  const [cardId] = await importCards(request, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: [[]],
  });
  await expect(
    callApi(request, "cards/undoRating", { id: cardId, dayRange }),
  ).rejects.toThrow("404");
});

test("the queue's intervals are what each rating applies", async ({
  request,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  // On a new card, Easy gives an interval that fuzz moves, and the others
  // follow the deck's steps
  for (const rating of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const deck = await callApi(request, "decks/createDeck", {
      name: `Rating ${rating}`,
    });
    await callApi(request, "cards/createCards", {
      deckId: deck.id,
      bookmarkIds: await importBookmarks(request, 1),
    });
    const { card } = await callApi(request, "cards/getStudyQueue", {
      deckId: deck.id,
      dayRange,
    });
    await callApi(request, "cards/rateCard", {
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

test("counts follow the client's day", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Day" });
  const bookmarkIds = await importBookmarks(request, 25);
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  const getCounts = async (dayRange: { start: string; end: string }) => {
    const queue = await callApi(request, "cards/getStudyQueue", {
      deckId: deck.id,
      dayRange,
    });
    return queue.counts;
  };

  // 25 new cards, capped at the daily limit of 20
  const today = createRangeFromNow({ startHours: -1, endHours: 23 });
  expect(await getCounts(today)).toEqual({ new: 20, learning: 0, review: 0 });

  // Start one card and graduate it to a review due in a day
  for (const rating of [Rating.Again, Rating.Good, Rating.Good]) {
    await callApi(request, "cards/rateCard", {
      id: created[0].id,
      rating,
      dayRange: today,
    });
  }
  expect(await getCounts(today)).toEqual({ new: 19, learning: 0, review: 0 });

  // In a day that starts after these reviews, the started card no longer
  // counts against the new card limit, and its review falls due before the
  // day ends
  const tomorrow = await callApi(request, "cards/getStudyQueue", {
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

test("card stats count cards by state and due day", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Stats" });
  const ids = await importBookmarks(request, 8);
  const cards = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: ids,
  });
  const now = Date.now();
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const end = Date.parse(dayRange.end);
  // Two cards stay new, though they were due at their creation
  const states: { state: State; due: number }[] = [
    { state: State.Review, due: now - 40 * DAY_MS },
    { state: State.Learning, due: now + MINUTE_MS },
    { state: State.Relearning, due: end + MINUTE_MS },
    { state: State.Review, due: end + DAY_MS - MINUTE_MS },
    { state: State.Review, due: end + 29 * DAY_MS - MINUTE_MS },
    { state: State.Review, due: end + 29 * DAY_MS + MINUTE_MS },
  ];
  for (const [i, { state, due }] of states.entries()) {
    await setServerCardState(cards.created[i].id, {
      state,
      due: new Date(due).toISOString(),
    });
  }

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
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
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
  await callApi(request, "cards/rateCard", {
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

test("a card isn't listed with another user's video when its bookmark id comes back", async ({
  request,
  playwright,
}) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Mine" });
  const [bookmarkId] = await importBookmarks(request, 1);
  await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });
  await callApi(request, "bookmarks/deleteBookmark", { id: bookmarkId });

  // Bookmark ids are global, so another user can create one with the same id
  const otherRequest = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  await callApi(otherRequest, "auth/register", {
    username: `decks-other-${uid()}`,
    password: "testpassword",
  });
  const otherVideo = await callApi(otherRequest, "videos/createVideo", {
    youtubeId: `other-${uid()}`,
    title: "Theirs",
    ...DEFAULT_TRACK_FIELDS,
  });
  await callApi(otherRequest, "bookmarks/createBookmarks", {
    bookmarks: [{ id: bookmarkId, videoId: otherVideo.id, text: "단어" }],
  });
  await otherRequest.dispose();

  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items).toEqual([]);
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  request,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await callApi(request, "decks/createDeck", { name: "Steps" });
  const [bookmarkId] = await importBookmarks(request, 1);
  const {
    created: [{ id: cardId }],
  } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });
  // Again then Good leaves the card on the second of the default two steps
  for (const rating of [Rating.Again, Rating.Good]) {
    await callApi(request, "cards/rateCard", {
      id: cardId,
      rating,
      dayRange,
    });
  }
  await callApi(request, "decks/updateDeck", {
    id: deck.id,
    options: { learningSteps: ["1m"] },
  });

  await callApi(request, "cards/rateCard", {
    id: cardId,
    rating: Rating.Again,
    dayRange,
  });
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items[0].state).toBe(State.Learning);
});
