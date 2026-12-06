import { expect, test } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import type { CardListItem } from "../src/lib/scheduling.ts";
import { createTodayRange, importBookmarks } from "./decks-helper.ts";
import { callApi, DEFAULT_TRACK_FIELDS, setupDb, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ request }) => {
  await callApi(request, "auth/register", {
    username: `decks-${uid()}`,
    password: "testpassword",
  });
});

test("create and list decks and cards", async ({ request }) => {
  const dayRange = createTodayRange();
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  expect(deck.id).toMatch(/^[0-9a-f-]{36}$/);
  const other = await callApi(request, "decks/createDeck", { name: "Other" });

  const bookmarkIds = await importBookmarks(request, 3);
  const created = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  expect(created.created.map((card: CardListItem) => card.bookmarkId)).toEqual(
    bookmarkIds,
  );
  expect(created.skipped).toEqual([]);

  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items.map((card: CardListItem) => card.bookmarkId)).toEqual(
    bookmarkIds,
  );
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
});

test("a bookmark that already has a card in the deck is skipped", async ({
  request,
}) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  const bookmarkIds = await importBookmarks(request, 3);
  await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(0, 2),
  });

  const again = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: bookmarkIds.slice(1),
  });
  expect(again.created.map((card: CardListItem) => card.bookmarkId)).toEqual([
    bookmarkIds[2],
  ]);
  expect(again.skipped).toEqual([bookmarkIds[1]]);
});

test("cards can only use the user's own bookmarks", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  await expect(
    callApi(request, "cards/createCards", {
      deckId: deck.id,
      bookmarkIds: [crypto.randomUUID()],
    }),
  ).rejects.toThrow("404");
});

test("delete a card", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: await importBookmarks(request, 3),
  });

  await callApi(request, "cards/deleteCard", { id: created[0].id });
  const { items } = await callApi(request, "cards/listCards", {
    deckId: deck.id,
  });
  expect(items).toHaveLength(2);
});

test("deleting a deck deletes its cards and their review logs", async ({
  request,
}) => {
  const dayRange = createTodayRange();
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: await importBookmarks(request, 1),
  });
  await callApi(request, "cards/reviewCard", {
    id: created[0].id,
    rating: Rating.Good,
    dayRange,
  });

  await callApi(request, "decks/deleteDeck", { id: deck.id });
  expect(
    (await callApi(request, "decks/listDecks", { dayRange })).items,
  ).toEqual([]);
  await expect(
    callApi(request, "cards/listCards", { deckId: deck.id }),
  ).rejects.toThrow("404");
});

test("get and update deck options", async ({ request }) => {
  const dayRange = createTodayRange();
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
    },
  });

  // Each field is optional, and the others keep their values
  await callApi(request, "decks/updateDeck", { id: deck.id, name: "한국어" });
  await callApi(request, "decks/updateDeck", {
    id: deck.id,
    options: { newPerDay: 1, learningSteps: ["5m"] },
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
    },
  });

  await expect(
    callApi(request, "decks/updateDeck", {
      id: deck.id,
      options: { learningSteps: ["5 minutes"] },
    }),
  ).rejects.toThrow("400");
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
