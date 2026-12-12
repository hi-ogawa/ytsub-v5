import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  addCards,
  addCardsWithHistory,
  createDayRange,
  createStudyHelper,
  createTimeHelper,
  registerUser,
  rpcTest as test,
} from "./helper.ts";

test.beforeEach(async ({ rpc }) => {
  await registerUser(rpc);
});

test("a card rated Again comes back within the learn-ahead limit", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Again" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  const {
    bookmarkIds: [bookmarkId],
    cardIds: [cardId],
  } = await addCards(rpc, {
    deckId: deck.id,
    cards: [{ state: State.New }],
  });

  const queue = await study.getQueue();
  expect(queue.card!.id).toBe(cardId);
  expect(queue.card!.bookmarkId).toBe(bookmarkId);
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });

  // Again schedules the 1 minute step, and Good the 10 minute step, both
  // within the 20 minute learn-ahead limit, so the card comes back.
  const afterAgain = await study.rate(cardId, Rating.Again);
  expect(afterAgain.card!.id).toBe(cardId);
  expect(afterAgain.card!.state).toBe(State.Learning);
  expect(afterAgain.counts).toEqual({ new: 0, learning: 1, review: 0 });
  const afterGood = await study.rate(cardId, Rating.Good);
  expect(afterGood.card!.id).toBe(cardId);
  expect(afterGood.counts).toEqual({ new: 0, learning: 1, review: 0 });

  // Good on the last step graduates the card to a review due in a day
  const graduated = await study.rate(cardId, Rating.Good);
  expect(graduated.card).toBeUndefined();
  expect(graduated.counts).toEqual({ new: 0, learning: 0, review: 0 });
  expect(graduated.upcomingLearning).toBeUndefined();
  const card = await study.getCard(cardId);
  expect(card.state).toBe(State.Review);
  expect(card.reps).toBe(3);
});

test("learning cards due later today come apart from the queue's counts", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Later" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  const { cardIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: [
      { state: State.Learning, due: -MINUTE_MS },
      // The relearning card comes first but is due later, so the next one is
      // picked by due time across both states
      { state: State.Relearning, due: 2 * HOUR_MS },
      { state: State.Learning, due: 30 * MINUTE_MS },
      // Tomorrow, past the day's end
      { state: State.Learning, due: 30 * HOUR_MS },
    ],
  });

  const queue = await study.getQueue();
  expect(queue.card!.id).toBe(cardIds[0]);
  expect(queue.counts).toEqual({ new: 0, learning: 1, review: 0 });
  // The card due in 30 minutes is handed out 20 minutes early, at the learn-ahead limit
  const { due } = await study.getCard(cardIds[2]);
  expect(queue.upcomingLearning).toEqual({
    count: 2,
    nextReadyAt: new Date(Date.parse(due) - 20 * MINUTE_MS).toISOString(),
  });

  // Easy graduates the card due now, which finishes the queue for now
  const finished = await study.rate(cardIds[0], Rating.Easy);
  expect(finished.card).toBeUndefined();
  expect(finished.counts).toEqual({ new: 0, learning: 0, review: 0 });
  expect(finished.upcomingLearning?.count).toBe(2);
});

test("the new card limit applies to the queue", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Limit" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ state: State.New }, { state: State.New }],
  });
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { newPerDay: 1 },
  });
  const queue = await study.getQueue();
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });
});

test("counts follow the client's day", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Day" });
  const { cardIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 25 }, () => ({ state: State.New })),
  });
  const today = createStudyHelper(rpc, { deckId: deck.id });

  // 25 new cards, capped at the daily limit of 20
  expect((await today.getQueue()).counts).toEqual({
    new: 20,
    learning: 0,
    review: 0,
  });

  // Start one card and graduate it to a review due in a day
  for (const rating of [Rating.Again, Rating.Good, Rating.Good]) {
    await today.rate(cardIds[0], rating);
  }
  expect((await today.getQueue()).counts).toEqual({
    new: 19,
    learning: 0,
    review: 0,
  });

  // In a day that starts after these reviews, the started card no longer
  // counts against the new card limit, and its review falls due before the
  // day ends
  const tomorrow = await createStudyHelper(rpc, {
    deckId: deck.id,
    dayRange: createDayRange({ startHours: 1, endHours: 25 }),
  }).getQueue();
  expect(tomorrow.counts).toEqual({ new: 20, learning: 0, review: 1 });
  // New cards come before reviews
  expect(tomorrow.card!.state).toBe(State.New);
  // A day the client ends earlier, such as one shortened by daylight saving,
  // ends before the review is due
  const shortDay = await createStudyHelper(rpc, {
    deckId: deck.id,
    dayRange: createDayRange({ startHours: 1, endHours: 23 }),
  }).getQueue();
  expect(shortDay.counts).toEqual({ new: 20, learning: 0, review: 0 });
});

test("cards whose bookmark is deleted leave the queue", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Deleted" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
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

  const queue = await study.getQueue();
  expect(queue.card!.id).toBe(cardIds[4]);
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 1 });
});

test("a deck with the random order shuffles reviews due today, after overdue ones, in an order that holds through the day", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Shuffle" });
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { reviewCardOrder: "dueDayRandom" },
  });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  // Today's cards are due a minute apart in the order they were learned, and
  // the last card learned is due yesterday
  const ratings = [Rating.Good, Rating.Good];
  const { cardIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: [
      ...Array.from({ length: 10 }, (_, i) => ({
        ratings,
        state: State.Review,
        due: -(10 - i) * MINUTE_MS,
      })),
      { ratings, state: State.Review, due: -30 * HOUR_MS },
    ],
  });
  const today = cardIds.slice(0, -1);
  const overdue = cardIds[today.length];

  let queue = await study.getQueue();
  expect(queue.counts).toEqual({ new: 0, learning: 0, review: 11 });
  const order: string[] = [];
  while (queue.card) {
    expect((await study.getQueue()).card!.id).toBe(queue.card!.id);
    order.push(queue.card!.id);
    // Good puts the card off past today
    queue = await study.rate(queue.card!.id, Rating.Good);
  }
  expect(order[0]).toBe(overdue);
  expect(order.slice(1).toSorted()).toEqual(today.toSorted());
  expect(order.slice(1)).not.toEqual(today);
});

test("reviews come by their exact due time by default", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Due" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  // The cards are due a minute apart in the order they were learned
  const { cardIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 10 }, (_, i) => ({
      ratings: [Rating.Good, Rating.Good],
      state: State.Review,
      due: -(10 - i) * MINUTE_MS,
    })),
  });

  let queue = await study.getQueue();
  const order: string[] = [];
  while (queue.card) {
    order.push(queue.card.id);
    queue = await study.rate(queue.card.id, Rating.Good);
  }
  expect(order).toEqual(cardIds);
});

test("the random order shuffles new cards, and the deck can switch back to the order added", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Random" });
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { newCardOrder: "random" },
  });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  const { cardIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 10 }, () => ({ state: State.New })),
  });

  const randomOrder = await study.studyNewCards(5);
  expect(randomOrder).not.toEqual(cardIds.slice(0, 5));

  await rpc.decks.updateDeck({
    id: deck.id,
    options: { newCardOrder: "added" },
  });
  expect(await study.studyNewCards(5)).toEqual(
    cardIds.filter((id) => !randomOrder.includes(id)),
  );
});

test("in the random order, a card added late in study is as likely as any card waiting to come next", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Random" });
  await rpc.decks.updateDeck({
    id: deck.id,
    // Room for the 192 new cards studied today
    options: { newCardOrder: "random", newPerDay: 200 },
  });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 200 }, () => ({ state: State.New })),
  });
  await study.studyNewCards(180);
  const { cardIds: addedIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 20 }, () => ({ state: State.New })),
  });

  // With 20 cards waiting and 20 added, a uniform shuffle starts with 12
  // added cards, or with none, 1 time in 44,000 each. A key fixed at creation
  // puts each added card ahead of the cards waiting 9 times in 10, so 12 come
  // first almost always, and a cursor that ignored the cards introduced would
  // put every added card behind them.
  const order = await study.studyNewCards(12);
  const addedCount = order.filter((id) => addedIds.includes(id)).length;
  expect(addedCount).toBeGreaterThan(0);
  expect(addedCount).toBeLessThan(12);
});

test("in the random order, cards added during study mix in among the cards waiting without reordering them", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Random" });
  await rpc.decks.updateDeck({
    id: deck.id,
    // Room for the 30 new cards studied today
    options: { newCardOrder: "random", newPerDay: 30 },
  });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 20 }, () => ({ state: State.New })),
  });

  // Studying every card and undoing the last 10 reveals the order of the 10
  // cards left waiting
  const order = await study.studyNewCards(20);
  for (const cardId of order.slice(10).toReversed()) {
    await study.undo(cardId);
  }
  const waiting = order.slice(10);

  const { cardIds: addedIds } = await addCards(rpc, {
    deckId: deck.id,
    cards: Array.from({ length: 10 }, () => ({ state: State.New })),
  });
  const laterOrder = await study.studyNewCards(20);

  expect(laterOrder.filter((id) => !addedIds.includes(id))).toEqual(waiting);
  expect(laterOrder.toSorted()).toEqual([...waiting, ...addedIds].toSorted());
  // Undo moves the cursor back, so the added cards mix in. Drawn above the
  // undone cards, all 10 would come last, which a uniform shuffle does 1 time
  // in 184,756.
  expect(new Set(laterOrder.slice(10))).not.toEqual(new Set(addedIds));
});

test("the queue's intervals are what each rating applies", async ({ rpc }) => {
  // On a new card, Easy gives an interval that fuzz moves, and the others
  // follow the deck's steps
  for (const rating of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const deck = await rpc.decks.createDeck({ name: `Rating ${rating}` });
    const study = createStudyHelper(rpc, { deckId: deck.id });
    await addCards(rpc, {
      deckId: deck.id,
      cards: [{ state: State.New }],
    });
    const { card } = await study.getQueue();
    await study.rate(card!.id, rating);
    const rated = await study.getCard(card!.id);
    expect(card!.intervals[rating]).toBe(
      Date.parse(rated.due) - Date.parse(rated.lastReview!),
    );
  }
});

test("a review counts days from the user's day start", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Today" });
  // Both cards were rated Good half an hour into today, which started an hour
  // ago, and only the day of the next rating differs
  const time = createTimeHelper(createDayRange().start);
  const { cardIds } = await addCardsWithHistory(rpc, {
    deckId: deck.id,
    dayStart: time.add(),
    cards: [
      {
        reviews: [
          { rating: Rating.Good, reviewedAt: time.add({ minutes: 30 }) },
        ],
      },
      {
        reviews: [
          { rating: Rating.Good, reviewedAt: time.add({ minutes: 30 }) },
        ],
      },
    ],
  });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  await study.rate(cardIds[0], Rating.Good);
  // A day that started a quarter of an hour ago, after the first review
  await createStudyHelper(rpc, {
    deckId: deck.id,
    dayRange: createDayRange({ startHours: -0.25, endHours: 23.75 }),
  }).rate(cardIds[1], Rating.Good);
  expect((await study.getCard(cardIds[0])).scheduledDays).toBe(2);
  // About 7 days, which fuzz moves
  expect(
    (await study.getCard(cardIds[1])).scheduledDays,
  ).toBeGreaterThanOrEqual(5);
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Steps" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  const {
    cardIds: [cardId],
  } = await addCards(rpc, {
    deckId: deck.id,
    cards: [{ state: State.New }],
  });
  // Again then Good leaves the card on the second of the default two steps
  for (const rating of [Rating.Again, Rating.Good]) {
    await study.rate(cardId, rating);
  }
  await rpc.decks.updateDeck({
    id: deck.id,
    options: { learningSteps: ["1m"] },
  });

  await study.rate(cardId, Rating.Again);
  expect((await study.getCard(cardId)).state).toBe(State.Learning);
});

/** Cards in each state the queue serves, with the review logs that led there */
const UNDO_CASES = [
  {
    name: "a new card rated Good",
    card: { state: State.New },
    rating: Rating.Good,
  },
  {
    name: "a review rated Again",
    card: {
      ratings: [Rating.Good, Rating.Good],
      state: State.Review,
      due: -HOUR_MS,
    },
    rating: Rating.Again,
  },
  {
    name: "a review rated Good",
    card: {
      ratings: [Rating.Good, Rating.Good],
      state: State.Review,
      due: -HOUR_MS,
    },
    rating: Rating.Good,
  },
  {
    name: "a relearning card rated Again",
    card: { ratings: [Rating.Good, Rating.Good, Rating.Again] },
    rating: Rating.Again,
  },
] as const;

for (const { name, card, rating } of UNDO_CASES) {
  test(`undo restores ${name}`, async ({ rpc }) => {
    const deck = await rpc.decks.createDeck({ name: "Undo" });
    const study = createStudyHelper(rpc, { deckId: deck.id });
    const {
      cardIds: [cardId],
    } = await addCards(rpc, { deckId: deck.id, cards: [card] });
    const before = await study.getCardSnapshot(cardId);
    const queue = await study.getQueue();

    await study.rate(cardId, rating);
    const undone = await study.undo(cardId);

    expect(await study.getCardSnapshot(cardId)).toEqual(before);
    expect(undone).toEqual({
      ...queue,
      card: { ...queue.card, intervals: expect.any(Object) },
    });
  });
}

test("undo returns the undone card, not the queue's next one", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  const {
    cardIds: [reviewCardId, newCardId],
  } = await addCards(rpc, {
    deckId: deck.id,
    cards: [{ ratings: [Rating.Good, Rating.Good] }, { state: State.New }],
  });

  await study.rate(reviewCardId, Rating.Good);
  const undone = await study.undo(reviewCardId);
  const queue = await study.getQueue();

  // New cards come before reviews
  expect(queue.card!.id).toBe(newCardId);
  expect(undone.card!.id).toBe(reviewCardId);
  expect(undone.counts).toEqual(queue.counts);
});

test("undo of a card without reviews isn't found", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Undo" });
  const study = createStudyHelper(rpc, { deckId: deck.id });
  const {
    cardIds: [cardId],
  } = await addCards(rpc, { deckId: deck.id, cards: [{ state: State.New }] });
  await expect(study.undo(cardId)).rejects.toMatchObject({ code: "NOT_FOUND" });
});
