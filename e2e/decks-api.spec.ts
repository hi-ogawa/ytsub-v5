import { type APIRequestContext, expect, test } from "@playwright/test";
import { type Grade, Rating, State } from "ts-fsrs";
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

/** A day from `start` to `end` hours from now, as a client sends it */
const getDayRange = (start: number, end: number) => {
  const toTime = (hours: number) =>
    new Date(Date.now() + hours * 3600_000).toISOString();
  return { start: toTime(start), end: toTime(end) };
};

test("create, list, and delete decks and cards", async ({ request }) => {
  const dayRange = getDayRange(-1, 23);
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
  await callApi(request, "cards/reviewCard", {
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

test("get and update deck options", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Korean" });
  expect(await callApi(request, "decks/getDeck", { id: deck.id })).toEqual({
    id: deck.id,
    name: "Korean",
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
  expect(await callApi(request, "decks/getDeck", { id: deck.id })).toEqual({
    id: deck.id,
    name: "한국어",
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

  // The new card limit applies to the queue
  const bookmarkIds = await importBookmarks(request, 2);
  await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  const queue = await callApi(request, "cards/getQueue", {
    deckId: deck.id,
    dayRange: getDayRange(-1, 23),
  });
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });
});

test("a card rated Again comes back within the learn-ahead limit", async ({
  request,
}) => {
  const dayRange = getDayRange(-1, 23);
  const deck = await callApi(request, "decks/createDeck", { name: "Again" });
  const [bookmarkId] = await importBookmarks(request, 1);
  const {
    created: [{ id: cardId }],
  } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });

  const queue = await callApi(request, "cards/getQueue", {
    deckId: deck.id,
    dayRange,
  });
  expect(queue.card.id).toBe(cardId);
  expect(queue.card.bookmarkId).toBe(bookmarkId);
  expect(queue.counts).toEqual({ new: 1, learning: 0, review: 0 });

  const review = (rating: Grade) =>
    callApi(request, "cards/reviewCard", { id: cardId, rating, dayRange });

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

test("counts follow the client's day", async ({ request }) => {
  const deck = await callApi(request, "decks/createDeck", { name: "Day" });
  const bookmarkIds = await importBookmarks(request, 25);
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  const getCounts = async (dayRange: { start: string; end: string }) => {
    const queue = await callApi(request, "cards/getQueue", {
      deckId: deck.id,
      dayRange,
    });
    return queue.counts;
  };

  // 25 new cards, capped at the daily limit of 20
  const today = getDayRange(-1, 23);
  expect(await getCounts(today)).toEqual({ new: 20, learning: 0, review: 0 });

  // Start one card and graduate it to a review due in a day
  for (const rating of [Rating.Again, Rating.Good, Rating.Good]) {
    await callApi(request, "cards/reviewCard", {
      id: created[0].id,
      rating,
      dayRange: today,
    });
  }
  expect(await getCounts(today)).toEqual({ new: 19, learning: 0, review: 0 });

  // In a day that starts after these reviews, the started card no longer
  // counts against the new card limit, and its review falls due before the
  // day ends
  const tomorrow = await callApi(request, "cards/getQueue", {
    deckId: deck.id,
    dayRange: getDayRange(1, 25),
  });
  expect(tomorrow.counts).toEqual({ new: 20, learning: 0, review: 1 });
  // New cards come before reviews
  expect(tomorrow.card.state).toBe(State.New);
  // A day the client ends earlier, such as one shortened by daylight saving,
  // ends before the review is due
  expect(await getCounts(getDayRange(1, 23))).toEqual({
    new: 20,
    learning: 0,
    review: 0,
  });
});

test("a card doesn't show another user's video when its bookmark id comes back", async ({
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
  expect(items[0].videoId).toBeNull();
  expect(items[0].youtubeId).toBeNull();
});

test("Again keeps a card learning after the deck's steps get shorter", async ({
  request,
}) => {
  const dayRange = getDayRange(-1, 23);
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
