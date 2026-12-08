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

test("pages of review logs add up to one read, even when a page ends between logs at the same time", async ({
  rpc,
}) => {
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
          // At the same time as the first card's second review, so the logs
          // tie on reviewedAt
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

  // One read returns only this deck's logs, ordered by reviewedAt, then id,
  // with every column but deckId
  const all = await rpc.decks.listReviewLogs({ deckId: deck.id });
  expect(all.items.map((log) => log.cardId)).toEqual([
    first,
    second,
    expect.any(String),
    expect.any(String),
  ]);
  expect(all.items).toEqual(
    all.items.toSorted(
      (a, b) =>
        a.reviewedAt.localeCompare(b.reviewedAt) || a.id.localeCompare(b.id),
    ),
  );
  expect(all.items[0]).toMatchObject({
    rating: Rating.Good,
    reviewedAt: time.add({ days: -3 }),
    state: State.New,
    stateAfter: State.Learning,
  });
  expect(all.items[0]).not.toHaveProperty("deckId");

  // Paging is correct when the pages return exactly what one read does: every
  // log once, in order. The first page ends between the two tied logs, where
  // a cursor on reviewedAt alone would skip or repeat one
  const firstPage = await rpc.decks.listReviewLogs({
    deckId: deck.id,
    limit: 3,
  });
  const secondPage = await rpc.decks.listReviewLogs({
    deckId: deck.id,
    limit: 3,
    cursor: firstPage.nextCursor,
  });
  expect(firstPage.items.at(-1)!.reviewedAt).toBe(
    secondPage.items[0].reviewedAt,
  );
  expect([...firstPage.items, ...secondPage.items]).toEqual(all.items);
  expect(secondPage.nextCursor).toBeUndefined();

  // since returns the logs from that time on, the two tied ones here
  const recent = await rpc.decks.listReviewLogs({
    deckId: deck.id,
    since: time.add({ days: -1 }),
  });
  expect(recent.items).toEqual(all.items.slice(2));
});
