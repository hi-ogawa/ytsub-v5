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

/**
 * A stand-in for YouTube's IFrame API, served in place of the real script. Its
 * player becomes ready only when the test calls `readyPlayer()`, and counts the
 * plays it's asked for in `playCount`.
 */
function stubIframeApi() {
  const stubWindow = window as any;
  stubWindow.playCount = 0;
  stubWindow.YT = {
    Player: class {
      constructor(_element: unknown, options: any) {
        stubWindow.readyPlayer = () => options.events.onReady();
      }
      playVideo() {
        stubWindow.playCount++;
      }
      pauseVideo() {}
      seekTo() {}
      cueVideoById() {}
      getCurrentTime() {
        return 0;
      }
      getPlayerState() {
        return -1;
      }
      destroy() {}
    },
  };
  stubWindow.onYouTubeIframeAPIReady();
}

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

  // The viewer's aborted request leaves the API loader waiting for good, so
  // the stub takes effect from a fresh page load
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `(${stubIframeApi})()`,
    }),
  );
  await page.reload();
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

  // A reveal before the player is ready, as on a phone right after the review
  // opens, shows the back at once and plays the line when the player arrives
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(bookmark.translation)).toBeVisible();
  expect(await page.evaluate(() => (window as any).playCount)).toBe(0);
  await page.evaluate(() => (window as any).readyPlayer());
  await expect
    .poll(() => page.evaluate(() => (window as any).playCount))
    .toBe(1);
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
