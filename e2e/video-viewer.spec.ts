import { expect, test } from "@playwright/test";
import {
  fakeYouTubePlayer,
  getFakePlayerVars,
  getOffsetFromListCenter,
  login,
  openPulledVideo,
  SEED_YOUTUBE_ID,
  setFakePlayerTime,
  setupDb,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("pulled video opens in the viewer with its bookmarks and session-only settings", async ({
  page,
}) => {
  await openPulledVideo(page, SEED_YOUTUBE_ID);

  // Track label shows the session's languages instead of a track picker
  await expect(page.getByText("Korean · English")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Bookmarks (15)" })).toBeVisible();

  // Pulled bookmarks survive a reload from IndexedDB
  await page.reload();
  await expect(page.getByRole("tab", { name: "Bookmarks (15)" })).toBeVisible();

  await expect(page.getByTestId("sync-status")).toHaveAttribute(
    "data-sync-state",
    "synced",
  );
  await page.getByTitle("Settings").click();
  await expect(page.getByText("Auto-scroll")).toBeVisible();

  // The bookmarks page entry is a link, so it can open in a new tab
  const bookmarksPage = page.getByRole("menuitem", {
    name: "Open bookmarks page",
  });
  await expect(bookmarksPage).toHaveAttribute("href", "/");
  await bookmarksPage.click();
  await expect(page).toHaveURL("/");
});

test("?t link marks and shows its caption before the player plays", async ({
  page,
}) => {
  // The player stays off the network, so only the link can pick the caption
  await openPulledVideo(page, SEED_YOUTUBE_ID);
  // Row 30 runs from 128.7s to 133.8s
  await page.goto(`/videos/${SEED_YOUTUBE_ID}?t=130`);

  const row = page.locator("[data-index='30']");
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect.poll(() => getOffsetFromListCenter(row)).toBeLessThan(2);
  await expect(page.locator("[data-index='0']")).not.toBeInViewport();
});

test("viewer resumes paused where playback left off, unless a link or the end says otherwise", async ({
  page,
}) => {
  await openPulledVideo(page, SEED_YOUTUBE_ID);
  await fakeYouTubePlayer(page);
  await page.reload();

  // A reload fires pagehide, which saves the paused position. Row 30 runs
  // from 128.7s to 133.8s
  await setFakePlayerTime(page, 130);
  await page.reload();
  const row = page.locator("[data-index='30']");
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect.poll(() => getOffsetFromListCenter(row)).toBeLessThan(2);
  expect(await getFakePlayerVars(page)).toEqual({ start: 130, autoplay: 0 });

  // A ?t link takes precedence and plays
  await setFakePlayerTime(page, 130);
  await page.goto(`/videos/${SEED_YOUTUBE_ID}?t=60`);
  await expect(page.locator("[data-index='0']")).not.toBeInViewport();
  expect(await getFakePlayerVars(page)).toEqual({ start: 60, autoplay: 1 });

  // A video stopped near its end starts over
  await setFakePlayerTime(page, 590);
  await page.goto(`/videos/${SEED_YOUTUBE_ID}`);
  await expect(page.locator("[data-index='0']")).toBeInViewport();
  expect(await getFakePlayerVars(page)).toBeUndefined();
});

test("server-only video downloads in the viewer", async ({ page }) => {
  await page.route("https://www.youtube.com/**", (route) => route.abort());
  await login(page);
  await page.getByTestId(`video-card-${SEED_YOUTUBE_ID}`).click();
  await expect(page).toHaveURL(`/videos/${SEED_YOUTUBE_ID}`);

  await expect(
    page.getByText("This video is on the server but not on this device yet."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Download" }).click();

  await expect(page.getByRole("tab", { name: "Bookmarks (15)" })).toBeVisible();
  await expect(page.getByTestId("sync-status")).toHaveAttribute(
    "data-sync-state",
    "synced",
  );
});
