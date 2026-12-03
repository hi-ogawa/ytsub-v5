import { expect, type Page, test } from "@playwright/test";
import {
  callApi,
  login,
  OTHER_YOUTUBE_ID,
  SEED_YOUTUBE_ID,
  setupDb,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

/** What the stand-in player records, kept under one window property */
interface YouTubePlayerStub {
  playCount: number;
  cues: { videoId: string; startSeconds?: number }[];
  /** Makes the player ready, as the embed does once it loads */
  ready?: () => void;
}

declare global {
  interface Window {
    __e2e_youtubePlayerStub: YouTubePlayerStub;
  }
}

/**
 * A stand-in for YouTube's IFrame API, served in place of the real script. Its
 * player becomes ready only when the test calls `ready`.
 */
function stubIframeApi() {
  const stub: YouTubePlayerStub = { playCount: 0, cues: [] };
  window.__e2e_youtubePlayerStub = stub;
  // The globals the real script defines and calls
  const youtubeWindow = window as unknown as {
    YT: unknown;
    onYouTubeIframeAPIReady: () => void;
  };
  youtubeWindow.YT = {
    Player: class {
      constructor(
        _element: unknown,
        options: { events: { onReady: () => void } },
      ) {
        stub.ready = options.events.onReady;
      }
      playVideo() {
        stub.playCount++;
      }
      pauseVideo() {}
      seekTo() {}
      cueVideoById(cue: { videoId: string; startSeconds?: number }) {
        stub.cues.push(cue);
      }
      getCurrentTime() {
        return 0;
      }
      getPlayerState() {
        return -1;
      }
      destroy() {}
    },
  };
  youtubeWindow.onYouTubeIframeAPIReady();
}

function getPlayerStub(page: Page) {
  return page.evaluate(() => {
    const { playCount, cues } = window.__e2e_youtubePlayerStub;
    return { playCount, cues };
  });
}

test("review cards from two videos from the deck list", async ({ page }) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `(${stubIframeApi})()`,
    }),
  );
  await login(page);
  // The review reads each card's bookmark from this device
  for (const youtubeId of [SEED_YOUTUBE_ID, OTHER_YOUTUBE_ID]) {
    const badge = page
      .getByTestId(`video-card-${youtubeId}`)
      .getByTestId("video-sync-badge");
    await badge.click();
    await expect(badge).toHaveAttribute("data-sync-status", "synced");
  }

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
  await expect(deckLink.getByLabel("New 2")).toBeVisible();
  await deckLink.click();

  await expect(page).toHaveURL(`/decks/${deck.id}/review`);
  // Only the review page has the deck in its header. The deck list, which can
  // still be on screen here, has the same name and counts in its rows.
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Korean" })).toBeVisible();
  await expect(header.getByLabel("New 2")).toBeVisible();
  await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();

  // A reveal before the player is ready, as on a phone right after the review
  // opens, shows the back at once and plays the line when the player arrives
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(bookmark.translation)).toBeVisible();
  expect((await getPlayerStub(page)).playCount).toBe(0);
  await page.evaluate(() => window.__e2e_youtubePlayerStub.ready!());
  await expect.poll(async () => (await getPlayerStub(page)).playCount).toBe(1);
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
  const firstCue = (await getPlayerStub(page)).cues.at(-1)!;
  expect(String(Math.floor(firstCue.startSeconds!))).toBe(lineStart);

  // Easy graduates a new card past today. The next card is from another
  // video, which loads into the same player and plays on the reveal.
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await getPlayerStub(page)).cues.at(-1)?.videoId)
    .toBe(OTHER_YOUTUBE_ID);
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(otherBookmark.translation)).toBeVisible();
  expect((await getPlayerStub(page)).playCount).toBe(2);

  // That was the last card
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // Undo brings it back on its front, and only the last rating can be undone
  const undoButton = page.getByRole("button", { name: "Undo" });
  await undoButton.click();
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await expect(header.getByLabel("New 1")).toBeVisible();
  await expect(undoButton).toBeHidden();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(deckLink.getByLabel("New 0")).toBeVisible();
});
