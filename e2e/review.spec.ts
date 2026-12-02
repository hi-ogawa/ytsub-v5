import { expect, type Page, test } from "@playwright/test";
import { openPulledVideo, SEED_YOUTUBE_ID, setupDb } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

/** Call a server route with the page's login, as an agent creating cards would */
async function rpc(page: Page, path: string, data: object) {
  const response = await page.request.post(`/api/${path}`, {
    data: { json: data },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()).json;
}

test("review a card from the deck list", async ({ page }) => {
  await openPulledVideo(page, SEED_YOUTUBE_ID);
  const videos = await rpc(page, "videos/listVideos", {});
  const video = videos.items.find(
    (item: { youtubeId: string }) => item.youtubeId === SEED_YOUTUBE_ID,
  );
  const {
    items: [bookmark],
  } = await rpc(page, "bookmarks/listBookmarks", {
    videoId: video.id,
    limit: 1,
  });
  const deck = await rpc(page, "decks/createDeck", { name: "Korean" });
  await rpc(page, "cards/createCards", {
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

  // Easy graduates a new card past today, which finishes the deck
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(deckLink.getByLabel("New 0")).toBeVisible();
});
