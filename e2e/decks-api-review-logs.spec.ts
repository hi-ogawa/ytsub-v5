import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import {
  addCardsWithHistory,
  createDayRange,
  createTimeHelper,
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

test("review logs page in review order from a time on", async ({ rpc }) => {
  const dayRange = createDayRange();
  const time = createTimeHelper(dayRange.start);
  const deck = await rpc.decks.createDeck({ name: "Logs" });
  const other = await rpc.decks.createDeck({ name: "Other" });
  const {
    cardIds: [first, second],
  } = await addCardsWithHistory(rpc, {
    deckId: deck.id,
    dayStart: dayRange.start,
    cards: [
      {
        reviews: [
          { rating: Rating.Good, reviewedAt: time.add({ days: -3 }) },
          { rating: Rating.Again, reviewedAt: time.add({ days: -1 }) },
        ],
      },
      {
        reviews: [
          { rating: Rating.Easy, reviewedAt: time.add({ days: -2 }) },
          // At the same time as the first card's second review
          { rating: Rating.Hard, reviewedAt: time.add({ days: -1 }) },
        ],
      },
    ],
  });
  await addCardsWithHistory(rpc, {
    deckId: other.id,
    dayStart: dayRange.start,
    cards: [
      {
        reviews: [{ rating: Rating.Good, reviewedAt: time.add({ days: -2 }) }],
      },
    ],
  });

  const firstPage = await rpc.decks.listReviewLogs({
    deckId: deck.id,
    limit: 3,
  });
  const lastLog = firstPage.items.at(-1)!;
  const secondPage = await rpc.decks.listReviewLogs({
    deckId: deck.id,
    limit: 3,
    after: { reviewedAt: lastLog.reviewedAt, id: lastLog.id },
  });
  expect(secondPage.items).toHaveLength(1);
  const logs = [...firstPage.items, ...secondPage.items];
  expect(logs.map((log) => [log.cardId, log.rating])).toEqual([
    [first, Rating.Good],
    [second, Rating.Easy],
    expect.anything(),
    expect.anything(),
  ]);
  // Logs at the same time follow their ids
  const tied = logs.slice(2);
  expect(tied.map((log) => log.id)).toEqual(
    tied.map((log) => log.id).toSorted(),
  );
  expect(tied.map((log) => [log.cardId, log.rating])).toEqual(
    expect.arrayContaining([
      [first, Rating.Again],
      [second, Rating.Hard],
    ]),
  );
  expect(logs[0]).toMatchObject({
    reviewedAt: time.add({ days: -3 }),
    state: State.New,
    stateAfter: State.Learning,
  });
  expect(logs[0]).not.toHaveProperty("deckId");

  const recent = await rpc.decks.listReviewLogs({
    deckId: deck.id,
    since: time.add({ days: -1 }),
  });
  expect(recent.items.map((log) => log.id)).toEqual([logs[2].id, logs[3].id]);
});
