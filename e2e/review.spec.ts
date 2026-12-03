import { expect, test } from "@playwright/test";
import {
  callApi,
  openPulledVideo,
  SEED_YOUTUBE_ID,
  setupDb,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("review a card from the deck list", async ({ page }) => {
  await openPulledVideo(page, SEED_YOUTUBE_ID);
  const videos = await callApi(page.request, "videos/listVideos", {});
  const video = videos.items.find(
    (item: { youtubeId: string }) => item.youtubeId === SEED_YOUTUBE_ID,
  );
  const {
    items: [bookmark],
  } = await callApi(page.request, "bookmarks/listBookmarks", {
    videoId: video.id,
    limit: 1,
  });
  const deck = await callApi(page.request, "decks/createDeck", {
    name: "Korean",
  });
  await callApi(page.request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: [bookmark.id],
  });

  await page.getByTestId("header-menu").click();
  await page.getByRole("menuitem", { name: "Decks" }).click();
  await expect(page).toHaveURL("/decks");
  const deckLink = page.getByRole("link", { name: /Korean/ });
  await expect(deckLink.getByLabel("New 1")).toBeVisible();
  await deckLink.click();

  await expect(page).toHaveURL(`/decks/${deck.id}/review`);
  // Only the review page has the deck in its header. The deck list, which can
  // still be on screen here, has the same name and counts in its rows.
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Korean" })).toBeVisible();
  await expect(header.getByLabel("New 1")).toBeVisible();
  await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(bookmark.translation)).toBeVisible();
  // Only the card's row links to the watch page
  await expect(page.getByTitle("Open in viewer")).toHaveCount(1);
  await expect(
    page.locator("[data-index]", { has: page.getByTitle("Open in viewer") }),
  ).toContainText(bookmark.text);

  // Easy graduates a new card past today, which finishes the deck
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(deckLink.getByLabel("New 0")).toBeVisible();
});
