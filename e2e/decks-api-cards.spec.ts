import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import {
  createRpcClient,
  createDayRange,
  DEFAULT_TRACK_FIELDS,
  addBookmarks,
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

test("create and list decks and cards", async ({ rpc }) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  expect(deck.id).toMatch(/^[0-9a-f-]{36}$/);
  const other = await rpc.decks.createDeck({ name: "Other" });

  const { bookmarkIds } = await addBookmarks(rpc, 3);
  const created = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds,
  });
  expect(created.created.map((card) => card.bookmarkId)).toEqual(bookmarkIds);
  expect(created.skipped).toEqual([]);

  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items.map((card) => card.bookmarkId)).toEqual(bookmarkIds);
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
});

test("cards page in creation order", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  const { bookmarkIds } = await addBookmarks(rpc, 3);
  await rpc.cards.createCards({ deckId: deck.id, bookmarkIds });

  const firstPage = await rpc.cards.listCards({ deckId: deck.id, limit: 2 });
  const secondPage = await rpc.cards.listCards({
    deckId: deck.id,
    limit: 2,
    cursor: firstPage.nextCursor,
  });
  expect(firstPage.items.map((card) => card.bookmarkId)).toEqual(
    bookmarkIds.slice(0, 2),
  );
  expect(secondPage.items.map((card) => card.bookmarkId)).toEqual(
    bookmarkIds.slice(2),
  );
  expect(secondPage.nextCursor).toBeUndefined();
});

test("a bookmark that already has a card in the deck is skipped", async ({
  rpc,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  const { bookmarkIds } = await addBookmarks(rpc, 3);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(0, 2),
  });

  const again = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(1),
  });
  expect(again.created.map((card) => card.bookmarkId)).toEqual([
    bookmarkIds[2],
  ]);
  expect(again.skipped).toEqual([bookmarkIds[1]]);
});

test("cards can only use the user's own bookmarks", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  await expect(
    rpc.cards.createCards({
      deckId: deck.id,
      bookmarkIds: [crypto.randomUUID()],
    }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("list each video's bookmarks and cards in a deck", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  const other = await rpc.decks.createDeck({ name: "Other" });
  const inDeck = await addBookmarks(rpc, 3);
  await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: inDeck.bookmarkIds,
  });
  const inOtherDeck = await addBookmarks(rpc, 2);
  await rpc.cards.createCards({
    deckId: other.id,
    bookmarkIds: inOtherDeck.bookmarkIds,
  });
  // Its card stays in the deck, but no longer counts, and the edit moves the
  // video above the one added later
  await rpc.bookmarks.deleteBookmark({ id: inDeck.bookmarkIds[0] });
  // A video without bookmarks isn't listed
  await rpc.videos.createVideo({
    youtubeId: `empty-${uid()}`,
    title: "No bookmarks",
    ...DEFAULT_TRACK_FIELDS,
  });

  const { items } = await rpc.decks.listVideos({ deckId: deck.id });
  expect(items).toEqual([
    {
      videoId: inDeck.videoId,
      youtubeId: inDeck.youtubeId,
      title: "V",
      bookmarkCount: 2,
      cardCount: 2,
    },
    {
      videoId: inOtherDeck.videoId,
      youtubeId: inOtherDeck.youtubeId,
      title: "V",
      bookmarkCount: 2,
      cardCount: 0,
    },
  ]);
});

test("leave archived videos out of a deck's video list", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  const kept = await addBookmarks(rpc, 1);
  const archived = await addBookmarks(rpc, 1);
  await rpc.videos.setArchived({ id: archived.videoId, archived: true });

  const listed = await rpc.decks.listVideos({ deckId: deck.id });
  expect(listed.items.map((item) => item.youtubeId)).toEqual([kept.youtubeId]);
  const all = await rpc.decks.listVideos({
    deckId: deck.id,
    includeArchived: true,
  });
  expect(all.items.map((item) => item.youtubeId)).toEqual([
    archived.youtubeId,
    kept.youtubeId,
  ]);
});

test("delete a card", async ({ rpc }) => {
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: (await addBookmarks(rpc, 3)).bookmarkIds,
  });

  await rpc.cards.deleteCard({ id: created[0].id });
  const { items } = await rpc.cards.listCards({
    deckId: deck.id,
  });
  expect(items).toHaveLength(2);
});

test("deleting a deck deletes its cards and their review logs", async ({
  rpc,
}) => {
  const dayRange = createDayRange();
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  const { created } = await rpc.cards.createCards({
    deckId: deck.id,
    bookmarkIds: (await addBookmarks(rpc, 1)).bookmarkIds,
  });
  await rpc.cards.rateCard({
    id: created[0].id,
    rating: Rating.Good,
    dayRange,
  });

  await rpc.decks.deleteDeck({ id: deck.id });
  expect((await rpc.decks.listDecks({ dayRange })).items).toEqual([]);
  await expect(rpc.cards.listCards({ deckId: deck.id })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});

test("get and update deck options", async ({ rpc }) => {
  const dayRange = createDayRange();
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
      reviewCardOrder: "due",
      newCardOrder: "added",
    },
  });

  // Each field is optional, and the others keep their values
  await rpc.decks.updateDeck({ id: deck.id, name: "한국어" });
  await rpc.decks.updateDeck({
    id: deck.id,
    options: {
      newPerDay: 1,
      learningSteps: ["5m"],
      reviewCardOrder: "dueDayRandom",
      newCardOrder: "random",
    },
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
      reviewCardOrder: "dueDayRandom",
      newCardOrder: "random",
    },
  });

  await expect(
    rpc.decks.updateDeck({
      id: deck.id,
      options: { learningSteps: ["5 minutes"] },
    }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
});

test("a card isn't listed with another user's video when its bookmark id comes back", async ({
  rpc,
  playwright,
}) => {
  const deck = await rpc.decks.createDeck({ name: "Mine" });
  const {
    bookmarkIds: [bookmarkId],
  } = await addBookmarks(rpc, 1);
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
