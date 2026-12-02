import { expect, test } from "@playwright/test";
import {
  fakeYouTubePlayer,
  getOffsetFromListCenter,
  login,
  openPulledVideo,
  SEED_YOUTUBE_ID,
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

test("viewer resumes where playback left off, unless a link or the end says otherwise", async ({
  page,
}) => {
  await openPulledVideo(page, SEED_YOUTUBE_ID);
  await fakeYouTubePlayer(page);
  await page.clock.install();
  await page.reload();
  const getRow = (index: number) => page.locator(`[data-index='${index}']`);

  // Row 30 runs from 128.7s to 133.8s, and row 31 to 138.5s
  await getRow(30).click();
  await expect(getRow(30)).toHaveAttribute("aria-current", "true");
  await page.clock.fastForward(2000);
  await page.reload();
  await expect(getRow(30)).toHaveAttribute("aria-current", "true");
  await expect.poll(() => getOffsetFromListCenter(getRow(30))).toBeLessThan(2);

  // The player starts there too, so playing on reaches the next row
  await getRow(30).click();
  await page.clock.fastForward(5000);
  await expect(getRow(31)).toHaveAttribute("aria-current", "true");

  // A seek while paused is kept when leaving within the app
  await getRow(31).click();
  await page.getByRole("button", { name: "Next bookmark" }).click();
  await expect(getRow(36)).toHaveAttribute("aria-current", "true");
  await page.clock.fastForward(1000);
  await page.getByTitle("Settings").click();
  await page.getByRole("menuitem", { name: "Open bookmarks page" }).click();
  await page.getByTestId(`video-card-${SEED_YOUTUBE_ID}`).click();
  await expect(getRow(36)).toHaveAttribute("aria-current", "true");

  // A ?t link takes precedence
  await page.goto(`/videos/${SEED_YOUTUBE_ID}?t=130`);
  await expect(getRow(30)).toHaveAttribute("aria-current", "true");

  // A video stopped in its last 5%, from 199.5s, starts over. The last row
  // begins at 197.8s
  await getRow(51).click();
  await expect(getRow(51)).toHaveAttribute("aria-current", "true");
  await page.clock.fastForward(3000);
  await page.goto(`/videos/${SEED_YOUTUBE_ID}`);
  await expect(getRow(0)).toBeInViewport();
  await expect(page.locator("[data-index][aria-current]")).toHaveCount(0);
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
