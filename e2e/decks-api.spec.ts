import { expect } from "@playwright/test";
import { type Grade, Rating, State } from "ts-fsrs";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  rpcTest as test,
  type TestRpcClient,
  createRpcClient,
  DEFAULT_TRACK_FIELDS,
  getServerReviewLogs,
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

/** Import a video with one bookmark per caption row and return the bookmark ids */
async function importBookmarks(
  rpc: TestRpcClient,
  count: number,
): Promise<string[]> {
  const ids = Array.from({ length: count }, () => crypto.randomUUID());
  await rpc.videos.importVideo({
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

/** Add one card per history of ratings, made a day apart from 10 days ago, and return the card ids */
async function addReviewedCards(
  rpc: TestRpcClient,
  {
    deckId,
    dayStart,
    histories,
  }: { deckId: string; dayStart: string; histories: Grade[][] },
): Promise<string[]> {
  const { created } = await rpc.cards.createCards({
    deckId,
    bookmarkIds: await importBookmarks(rpc, histories.length),
  });
  const start = Date.now() - 10 * DAY_MS;
  await rpc.cards.addReviews({
    deckId,
    dayStart,
    reviews: histories.flatMap((ratings, i) =>
      ratings.map((rating, day) => ({
        cardId: created[i].id,
        rating,
        reviewedAt: new Date(start + day * DAY_MS).toISOString(),
      })),
    ),
  });
  return created.map((card) => card.id);
}

const SEOUL_DAY_START = "2026-01-15T04:00:00+09:00";

/** The days from a card's last review to its due time */
const getIntervalDays = (card: { due: string; lastReview: string | null }) =>
  (Date.parse(card.due) - Date.parse(card.lastReview!)) / DAY_MS;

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

test("create, list, and delete decks and cards", async ({ rpc }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  expect(deck.id).toMatch(/^[0-9a-f-]{36}$/);
  const other = await rpc.decks.createDeck({ name: "Other" });

  const bookmarkIds = await importBookmarks(rpc, 3);
  const created = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(0, 2),
  });
  expect(created.created.map((c) => c.bookmarkId)).toEqual(
    bookmarkIds.slice(0, 2),
  );
  expect(created.skipped).toEqual([]);

  // A bookmark that already has a card in the deck is skipped
  const again = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(1),
  });
  expect(again.created.map((c) => c.bookmarkId)).toEqual([bookmarkIds[2]]);
  expect(again.skipped).toEqual([bookmarkIds[1]]);

  // Bookmarks must belong to the user
  await expect(
    rpc.cards.createCards({
      deckId: deck.id,
      bookmarkIds: [crypto.randomUUID()],
    }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });

  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items.map((c) => c.bookmarkId)).toEqual(bookmarkIds);
  expect(items[0].videoId).toBeGreaterThan(0);
  expect(items[0].youtubeId).toMatch(/^cards-/);
  expect(items[0].state).toBe(State.New);

  const decks = await rpc.decks.listDecks({ dayRange });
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

  await rpc.cards.deleteCard({
    id: items[0].id,
  });
  const afterDelete = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(afterDelete.items).toHaveLength(2);

  // Deleting a deck deletes its cards and their review logs
  await rpc.cards.rateCard({
    id: afterDelete.items[0].id,
    rating: Rating.Good,
    dayRange,
  });
  await rpc.decks.deleteDeck({ id: deck.id });
  await rpc.decks.deleteDeck({ id: other.id });
  expect((await rpc.decks.listDecks({ dayRange })).items).toEqual([]);
  await expect(rpc.cards.listCards({ deckId: deck.id })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});

test("reviews added to a card apply in time order", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Reviews" });
  const {
    created: [card],
  } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: await importBookmarks(rpc, 1),
  });

  const start = new Date("2026-11-17T10:00:00.000Z").getTime();
  const at = (minutes: number) =>
    new Date(start + minutes * MINUTE_MS).toISOString();
  const day = 24 * 60;
  await rpc.cards.addReviews({
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    // Out of order, applied by time
    reviews: [
      { cardId: card.id, rating: Rating.Good, reviewedAt: at(11) },
      { cardId: card.id, rating: Rating.Again, reviewedAt: at(0) },
      { cardId: card.id, rating: Rating.Again, reviewedAt: at(2 * day) },
      { cardId: card.id, rating: Rating.Good, reviewedAt: at(1) },
    ],
  });

  // Again and Good go through the deck's 1 and 10 minute steps, Good on the
  // last step graduates the card to a review a day later, and Again on that
  // review starts the 10 minute relearning step
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items[0]).toMatchObject({
    state: State.Relearning,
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
      // The card's creation time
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
});

test("a review can't go before one the card already has", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Reviews" });
  const {
    created: [card],
  } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: await importBookmarks(rpc, 1),
  });
  const input = {
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    reviews: [
      {
        cardId: card.id,
        rating: Rating.Good,
        reviewedAt: "2026-01-10T10:00:00+09:00",
      },
    ],
  };
  await rpc.cards.addReviews(input);

  // So a retried call fails instead of saving its reviews twice
  await expect(rpc.cards.addReviews(input)).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  expect(await getServerReviewLogs(card.id)).toHaveLength(1);
  // Nor can a card from another deck take reviews
  const other = await rpc.decks.createDeck({ name: "Other" });
  await expect(
    rpc.cards.addReviews({ ...input, deckId: other.id }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("add more reviews than one statement's variables hold", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Large" });
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: await importBookmarks(rpc, 30),
  });
  const start = Date.parse("2026-11-17T10:00:00.000Z");
  await rpc.cards.addReviews({
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    reviews: created.flatMap((card) =>
      Array.from({ length: 10 }, (_, i) => ({
        cardId: card.id,
        rating: Rating.Good,
        reviewedAt: new Date(start + i * MINUTE_MS).toISOString(),
      })),
    ),
  });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items).toHaveLength(30);
  expect(items.every((c) => c.reps === 10)).toBe(true);
});

test("added reviews count days from the user's day start", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Seoul" });
  const {
    created: [sameDay, nextDay],
  } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: await importBookmarks(rpc, 2),
  });
  const toReviews = (cardId: string, times: string[]) =>
    times.map((reviewedAt) => ({ cardId, rating: Rating.Good, reviewedAt }));
  await rpc.cards.addReviews({
    deckId: deck.id,
    dayStart: SEOUL_DAY_START,
    reviews: [
      // One day in Seoul, across midnight UTC
      ...toReviews(sameDay.id, [
        "2026-01-10T08:50:00+09:00",
        "2026-01-10T09:05:00+09:00",
      ]),
      // Two days in Seoul, on one UTC date
      ...toReviews(nextDay.id, [
        "2026-01-10T10:00:00+09:00",
        "2026-01-11T07:00:00+09:00",
      ]),
    ],
  });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(getIntervalDays(items[0])).toBe(2);
  // About 7 days, which fuzz moves
  expect(getIntervalDays(items[1])).toBeGreaterThanOrEqual(5);
});

test("a review counts days from the user's day start", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Today" });
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: await importBookmarks(rpc, 2),
  });
  // Both cards were rated Good half an hour ago, and only the day differs
  const reviewedAt = new Date(Date.now() - 30 * MINUTE_MS).toISOString();
  await rpc.cards.addReviews({
    deckId: deck.id,
    dayStart: createRangeFromNow({ startHours: -1, endHours: 23 }).start,
    reviews: created.map((card) => ({
      cardId: card.id,
      rating: Rating.Good,
      reviewedAt,
    })),
  });
  await rpc.cards.rateCard({
    id: created[0].id,
    rating: Rating.Good,
    dayRange: createRangeFromNow({ startHours: -1, endHours: 23 }),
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

test("get and update deck options", async ({ rpc }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  expect(await rpc.decks.getDeck({ id: deck.id, dayRange })).toEqual({
    id: deck.id,
    name: "Korean",
    counts: { new: 0, learning: 0, review: 0 },
    options: {
      newPerDay: 20,
      reviewsPerDay: 200,
      learningSteps: ["1m", "10m"],
      relearningSteps: ["10m"],
      desiredRetention: 0.9,
    },
  });

  // Each field is optional, and the others keep their values
  await rpc.decks.updateDeck({ id: deck.id, name: "한국어" });
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { newPerDay: 1, learningSteps: ["5m"] },
  });
  expect(await rpc.decks.getDeck({ id: deck.id, dayRange })).toEqual({
    id: deck.id,
    name: "한국어",
    counts: { new: 0, learning: 0, review: 0 },
    options: {
      newPerDay: 1,
      reviewsPerDay: 200,
      learningSteps: ["5m"],
      relearningSteps: ["10m"],
      desiredRetention: 0.9,
    },
  });

  await expect(
    rpc.decks.updateDeck({
      id: deck.id,
      options: { learningSteps: ["5 minutes"] },
    }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });

  // The new card limit applies to the queue
  const bookmarkIds = await importBookmarks(rpc, 2);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds,
  });
  const queue = await rpc.cards.getStudyQueue({
    deckId: deck.id,
    dayRange: createRangeFromNow({ startHours: -1, endHours: 23 }),
  });
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });
});

test("a card rated Again comes back within the learn-ahead limit", async ({
  rpc,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Again" });
  const [bookmarkId] = await importBookmarks(rpc, 1);
  const {
    created: [{ id: cardId }],
  } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });

  const queue = await rpc.cards.getStudyQueue({
    deckId: deck.id,
    dayRange,
  });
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
    const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
    const deck = await rpc.decks.createDeck({ name: "Undo" });
    const [cardId] = await addReviewedCards(rpc, {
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
    const queue = await rpc.cards.getStudyQueue({
      deckId: deck.id,
      dayRange,
    });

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
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const [reviewCardId, newCardId] = await addReviewedCards(rpc, {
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
  const queue = await rpc.cards.getStudyQueue({
    deckId: deck.id,
    dayRange,
  });

  // New cards come before reviews
  expect(queue.card!.id).toBe(newCardId);
  expect(undone.card!.id).toBe(reviewCardId);
  expect(undone.counts).toEqual(queue.counts);
});

test("cards whose bookmark is deleted leave the queue", async ({ rpc }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Deleted" });
  const bookmarkIds = await importBookmarks(rpc, 5);
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds,
  });
  const [learning, relearning, review, , kept] = created.map((card) => card.id);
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
    await rpc.bookmarks.deleteBookmark({ id: bookmarkId });
  }

  const queue = await rpc.cards.getStudyQueue({
    deckId: deck.id,
    dayRange,
  });
  expect(queue.card!.id).toBe(kept);
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 1 });
});

test("reviews due today come shuffled, after overdue ones, in an order that holds through the day", async ({
  rpc,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Shuffle" });
  const cardIds = await addReviewedCards(rpc, {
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
    rpc.cards.getStudyQueue({ deckId: deck.id, dayRange });

  let queue = await getStudyQueue();
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 11 });
  const order: string[] = [];
  while (queue.card) {
    expect((await getStudyQueue()).card!.id).toBe(queue.card.id);
    order.push(queue.card.id);
    // Good puts the card off past today
    queue = await rpc.cards.rateCard({
      id: queue.card.id,
      rating: Rating.Good,
      dayRange,
    });
  }
  expect(order[0]).toBe(overdue);
  expect(order.slice(1).toSorted()).toEqual(today.toSorted());
  expect(order.slice(1)).not.toEqual(today);
});

test("undo of a card without reviews isn't found", async ({ rpc }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const [cardId] = await addReviewedCards(rpc, {
    deckId: deck.id,
    dayStart: dayRange.start,
    histories: [[]],
  });
  await expect(
    rpc.cards.undoRating({ id: cardId, dayRange }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("the queue's intervals are what each rating applies", async ({ rpc }) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  // On a new card, Easy gives an interval that fuzz moves, and the others
  // follow the deck's steps
  for (const rating of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const deck = await rpc.decks.createDeck({
      name: `Rating ${rating}`,
    });
    await rpc.cards.createCards({
      deckId: deck.id,
      bookmarkIds: await importBookmarks(rpc, 1),
    });
    const { card } = await rpc.cards.getStudyQueue({
      deckId: deck.id,
      dayRange,
    });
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

test("counts follow the client's day", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Day" });
  const bookmarkIds = await importBookmarks(rpc, 25);
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds,
  });
  const getCounts = async (dayRange: { start: string; end: string }) => {
    const queue = await rpc.cards.getStudyQueue({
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
    await rpc.cards.rateCard({
      id: created[0].id,
      rating,
      dayRange: today,
    });
  }
  expect(await getCounts(today)).toEqual({ new: 19, learning: 0, review: 0 });

  // In a day that starts after these reviews, the started card no longer
  // counts against the new card limit, and its review falls due before the
  // day ends
  const tomorrow = await rpc.cards.getStudyQueue({
    deckId: deck.id,
    dayRange: createRangeFromNow({ startHours: 1, endHours: 25 }),
  });
  expect(tomorrow.counts).toEqual({ new: 20, learning: 0, review: 1 });
  // New cards come before reviews
  expect(tomorrow.card!.state).toBe(State.New);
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

test("card stats count cards by state and due day", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Stats" });
  const ids = await importBookmarks(rpc, 8);
  const cards = await rpc.cards.createCards({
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

  const stats = await rpc.decks.getStats({
    id: deck.id,
    dayRange,
  });
  expect(stats.cards.counts).toEqual({ new: 2, learning: 2, review: 4 });
  // The overdue card and the one in a minute are today, and the last card is
  // past the 30 days
  expect(stats.cards.due).toEqual([2, 2, ...Array(27).fill(0), 1]);
});

test("review stats count reviews by day and state, with retention", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Stats" });
  const {
    created: [card],
  } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: await importBookmarks(rpc, 1),
  });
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
  await rpc.cards.addReviews({
    deckId: deck.id,
    dayStart: dayRange.start,
    reviews: reviews.map(({ rating, time }) => ({
      cardId: card.id,
      rating,
      reviewedAt: new Date(time).toISOString(),
    })),
  });
  // A new card started today
  const [newBookmarkId] = await importBookmarks(rpc, 1);
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [newBookmarkId],
  });
  await rpc.cards.rateCard({
    id: created[0].id,
    rating: Rating.Again,
    dayRange,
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
  // Only Again on a card in review counts as forgotten
  expect(stats.reviews.retention).toEqual({ remembered: 3, total: 4 });
});

test("a card isn't listed with another user's video when its bookmark id comes back", async ({
  rpc,
  playwright,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Mine" });
  const [bookmarkId] = await importBookmarks(rpc, 1);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });
  await rpc.bookmarks.deleteBookmark({ id: bookmarkId });

  // Bookmark ids are global, so another user can create one with the same id
  const otherRequest = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  const otherRpc = createRpcClient(otherRequest);
  await otherRpc.auth.register({
    username: `decks-other-${uid()}`,
    password: "testpassword",
  });
  const otherVideo = await otherRpc.videos.createVideo({
    youtubeId: `other-${uid()}`,
    title: "Theirs",
    ...DEFAULT_TRACK_FIELDS,
  });
  await otherRpc.bookmarks.createBookmarks({
    bookmarks: [{ id: bookmarkId, videoId: otherVideo.id, text: "단어" }],
  });
  await otherRequest.dispose();

  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items).toEqual([]);
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  rpc,
}) => {
  const dayRange = createRangeFromNow({ startHours: -1, endHours: 23 });
  const deck = await rpc.decks.createDeck({ name: "Steps" });
  const [bookmarkId] = await importBookmarks(rpc, 1);
  const {
    created: [{ id: cardId }],
  } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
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
