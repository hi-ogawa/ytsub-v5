import { expect, type Page } from "@playwright/test";
import {
  callApi,
  expectStudyCounts,
  login,
  OTHER_YOUTUBE_ID,
  pullVideo,
  SEED_YOUTUBE_ID,
  setupDb,
  test,
  uid,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("study cards from two videos from the deck list", async ({
  page,
  player,
}) => {
  await login(page);
  // The study page reads each card's bookmark from this device
  await pullVideo(page, SEED_YOUTUBE_ID);
  await pullVideo(page, OTHER_YOUTUBE_ID);

  const videos = await callApi(page.request, "videos/listVideos", {});
  async function getFirstBookmark(youtubeId: string) {
    const video = videos.items.find(
      (item: { youtubeId: string }) => item.youtubeId === youtubeId,
    );
    const { items } = await callApi(page.request, "bookmarks/listBookmarks", {
      videoId: video.id,
      limit: 1,
    });
    return items[0];
  }
  const bookmark = await getFirstBookmark(SEED_YOUTUBE_ID);
  const otherBookmark = await getFirstBookmark(OTHER_YOUTUBE_ID);
  const deck = await callApi(page.request, "decks/createDeck", {
    name: "Korean",
  });
  // New cards come in the order they were created
  await callApi(page.request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmark.id, otherBookmark.id],
  });

  await page.getByTestId("header-menu").click();
  await page.getByRole("menuitem", { name: "Decks" }).click();
  await expect(page).toHaveURL("/decks");
  const deckLink = page.getByRole("link", { name: /Korean/ });
  await expectStudyCounts(deckLink, { new: 2, learning: 0, review: 0 });
  await deckLink.click();

  await expect(page).toHaveURL(`/decks/${deck.id}/study`);
  // Only the study page has counts in its header. The deck list, which can
  // still be on screen here, has the same counts in its rows.
  const header = page.getByRole("banner");
  await expectStudyCounts(header, { new: 2, learning: 0, review: 0 });
  await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();

  // A reveal before the player is ready, as on a phone right after the study
  // page opens, shows the back at once and plays the line when the player arrives
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(bookmark.translation)).toBeVisible();
  expect(await player.getPlayCount()).toBe(0);
  await player.makeReady();
  await expect.poll(() => player.getPlayCount()).toBe(1);
  // k pauses and resumes on the back
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(false);
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(true);
  // Only the card's row links to the watch page
  const viewerLink = page.getByTitle("Open in viewer");
  await expect(viewerLink).toHaveCount(1);
  await expect(page.locator("[data-index]", { has: viewerLink })).toContainText(
    bookmark.text,
  );
  // A phone may block that play, which comes after the tap, so the cue waits at
  // the card's line for the next play
  const lineStart = new URL(
    (await viewerLink.getAttribute("href"))!,
    page.url(),
  ).searchParams.get("t");
  const firstCue = (await player.getLastCue())!;
  expect(String(Math.floor(firstCue.startSeconds!))).toBe(lineStart);

  // Each rating says when the card comes back. Easy skips the deck's steps for
  // an interval in days, which fuzz varies between runs.
  await expect(page.getByTestId("rating-bar").getByRole("button")).toHaveText([
    "Again 1m",
    "Hard 5.5m",
    "Good 10m",
    /^Easy \d+d$/,
  ]);

  // Easy graduates a new card past today. The next card is from another
  // video, which loads into the same player and plays on the reveal.
  await page.getByRole("button", { name: "Easy" }).click();
  // The rating stops the line that was playing
  await expect.poll(() => player.getIsPlaying()).toBe(false);
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await player.getLastCue())?.videoId)
    .toBe(OTHER_YOUTUBE_ID);
  // k does nothing on the front, and Enter shows the answer
  await page.keyboard.press("k");
  await page.keyboard.press("Enter");
  await expect(page.getByText(otherBookmark.translation)).toBeVisible();
  expect(await player.getPlayCount()).toBe(3);

  // Enter rates Good, which keeps a new card learning, so it comes back
  await page.keyboard.press("Enter");
  await expectStudyCounts(header, { new: 0, learning: 1, review: 0 });
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();

  // Easy, pressed as 4, graduates that last card too and finishes the deck
  await page.keyboard.press("Enter");
  await page.keyboard.press("4");
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // Undo brings it back on its front, and only the last rating can be undone
  const undoButton = page.getByRole("button", { name: "Undo" });
  await undoButton.click();
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await expectStudyCounts(header, { new: 0, learning: 1, review: 0 });
  await expect(undoButton).toBeHidden();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // Ctrl+Z undoes too, as the header's button does
  await page.keyboard.press("ControlOrMeta+z");
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("4");
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // The finished screen and the header each have a link back
  const finished = page.getByTestId("study-finished");
  await finished.getByRole("link", { name: "Back to decks" }).click();
  await expectStudyCounts(deckLink, { new: 0, learning: 0, review: 0 });
  await deckLink.click();
  await header.getByRole("link", { name: "Back to decks" }).click();
  await expect(page).toHaveURL("/decks");
});

test("a card whose video isn't on this device pulls it from the study page", async ({
  page,
}) => {
  await login(page);
  const video = await getServerVideo(page, SEED_YOUTUBE_ID);
  const { items } = await callApi(page.request, "bookmarks/listBookmarks", {
    videoId: video.id,
    limit: 1,
  });
  const deck = await createDeckWithCard(page, items[0].id);

  await page.goto(`/decks/${deck.id}/study`);
  const syncStatus = page.getByRole("banner").getByTestId("sync-status");
  await expect(syncStatus).toHaveAttribute("data-sync-state", "pull");
  await expect(
    page.getByText("This card's bookmark isn't on this device yet."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText(items[0].text, { exact: true })).toBeVisible();
  await expect(syncStatus).toHaveAttribute("data-sync-state", "synced");
});

test("a card added on another device pulls this device's stale copy from the study page", async ({
  page,
}) => {
  await login(page);
  await pullVideo(page, OTHER_YOUTUBE_ID);
  const video = await getServerVideo(page, OTHER_YOUTUBE_ID);
  const { items } = await callApi(page.request, "bookmarks/listBookmarks", {
    videoId: video.id,
    limit: 1,
  });
  // Another device adds a bookmark on a line that already has one
  const text = `word-${uid()}`;
  await callApi(page.request, "bookmarks/createBookmarks", {
    bookmarks: [{ videoId: video.id, captionId: items[0].captionId, text }],
  });
  const { items: added } = await callApi(
    page.request,
    "bookmarks/listBookmarks",
    { videoId: video.id, limit: 100 },
  );
  const bookmark = added.find((item: { text: string }) => item.text === text);
  const deck = await createDeckWithCard(page, bookmark.id);

  await page.goto(`/decks/${deck.id}/study`);
  const syncStatus = page.getByRole("banner").getByTestId("sync-status");
  await expect(syncStatus).toHaveAttribute("data-sync-state", "pull");
  // The header's sync status pulls too, as it does for a card on screen
  await syncStatus.click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(syncStatus).toHaveAttribute("data-sync-state", "synced");
});

test("a deck that doesn't exist shows its error without retries", async ({
  page,
}) => {
  await login(page);
  // Three retries would delay the error by about 7s, past the default timeout
  await page.goto("/decks/unknown/study");
  await expect(page.getByText("Deck unknown not found")).toBeVisible();
});

async function getServerVideo(page: Page, youtubeId: string) {
  const videos = await callApi(page.request, "videos/listVideos", {});
  return videos.items.find(
    (item: { youtubeId: string }) => item.youtubeId === youtubeId,
  );
}

async function createDeckWithCard(page: Page, bookmarkId: number) {
  const deck = await callApi(page.request, "decks/createDeck", {
    name: `Deck ${uid()}`,
  });
  await callApi(page.request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmarkId],
  });
  return deck;
}

test("the study page's menu changes the text size the watch page uses", async ({
  page,
}) => {
  await login(page);
  await pullVideo(page, SEED_YOUTUBE_ID);
  const videos = await callApi(page.request, "videos/listVideos", {});
  const video = videos.items.find(
    (item: { youtubeId: string }) => item.youtubeId === SEED_YOUTUBE_ID,
  );
  const { items } = await callApi(page.request, "bookmarks/listBookmarks", {
    videoId: video.id,
    limit: 1,
  });
  const bookmark = items[0];
  const deck = await callApi(page.request, "decks/createDeck", {
    name: "Text size",
  });
  await callApi(page.request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmark.id],
  });

  await page.goto(`/decks/${deck.id}/study`);
  const front = page.getByText(bookmark.text, { exact: true });
  await expect(front).toHaveCSS("font-size", "34px");
  // The menu is on the back only
  await expect(page.getByTitle("Settings")).toBeHidden();
  await page.getByRole("button", { name: "Show answer" }).click();
  const caption = page.locator("[data-index] [data-side='0']").first();
  const translation = page.getByText(bookmark.translation);
  await expect(caption).toHaveCSS("font-size", "14px");
  await expect(translation).toHaveCSS("font-size", "14px");

  // The menu stays open while stepping, so the back resizes behind it
  await page.getByTitle("Settings").click();
  await page.getByRole("menuitem", { name: "Larger text" }).click();
  await page.getByRole("menuitem", { name: "Larger text" }).click();
  await expect(caption).toHaveCSS("font-size", "16px");
  await expect(translation).toHaveCSS("font-size", "16px");
  await page.keyboard.press("Escape");

  // The front keeps its size
  await page
    .getByTestId("rating-bar")
    .getByRole("button", { name: "Again" })
    .click();
  await expect(front).toHaveCSS("font-size", "34px");

  // The watch page shares the setting
  await page.goto(`/videos/${SEED_YOUTUBE_ID}`);
  await expect(page.locator("[data-index='0'] [data-side='0']")).toHaveCSS(
    "font-size",
    "16px",
  );
});
