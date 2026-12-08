import { expect } from "@playwright/test";
import {
  addBookmarks,
  createRpcClient,
  getOffsetFromListCenter,
  pullVideo,
  setupDb,
  test,
  uid,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ page }) => {
  await createRpcClient(page.request).auth.register({
    username: `viewer-${uid()}`,
    password: "testpassword",
  });
});

test("pulled video opens in the viewer with its bookmarks and session-only settings", async ({
  page,
}) => {
  const video = await addBookmarks(createRpcClient(page.request), 3);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  await page.goto(`/videos/${video.youtubeId}`);

  // Track label shows the session's languages instead of a track picker
  await expect(page.getByText("Korean · English")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Bookmarks (3)" })).toBeVisible();

  // Pulled bookmarks survive a reload from IndexedDB
  await page.reload();
  await expect(page.getByRole("tab", { name: "Bookmarks (3)" })).toBeVisible();

  await expect(page.getByTestId("sync-status")).toHaveAttribute(
    "data-sync-state",
    "synced",
  );
  await page.getByTitle("Settings").click();
  await expect(page.getByText("Auto-scroll")).toBeVisible();

  // The video list entry is a link, so it can open in a new tab
  const videoList = page.getByRole("menuitem", {
    name: "Open video list",
  });
  await expect(videoList).toHaveAttribute("href", "/");
  await videoList.click();
  await expect(page).toHaveURL("/");
});

test("?t link marks and shows its caption before the player plays", async ({
  page,
}) => {
  const video = await addBookmarks(createRpcClient(page.request), 40);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  // Row 30 runs from 31s to 32s
  await page.goto(`/videos/${video.youtubeId}?t=31.5`);

  const row = page.locator("[data-index='30']");
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect.poll(() => getOffsetFromListCenter(row)).toBeLessThan(2);
  await expect(page.locator("[data-index='0']")).not.toBeInViewport();
});

test("k plays and pauses the video", async ({ page, player }) => {
  const video = await addBookmarks(createRpcClient(page.request), 3);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  await page.goto(`/videos/${video.youtubeId}`);
  await player.makeReady();

  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(true);

  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(false);

  // The menu uses letter keys to move between its items, so k doesn't play or pause while one is open
  await page.getByTitle("Settings").click();
  await page.keyboard.press("k");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(await player.getIsPlaying()).toBe(false);

  // k under a Korean layout types ㅏ
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ㅏ", code: "KeyK" }),
    ),
  );
  await expect.poll(() => player.getIsPlaying()).toBe(true);

  // A held key toggles once
  await page.keyboard.down("k");
  await page.keyboard.down("k");
  await page.keyboard.up("k");
  await expect.poll(() => player.getIsPlaying()).toBe(false);
});

test("server-only video downloads in the viewer", async ({ page }) => {
  const video = await addBookmarks(createRpcClient(page.request), 3);
  await page.goto("/");
  await page.getByTestId(`video-card-${video.youtubeId}`).click();
  await expect(page).toHaveURL(`/videos/${video.youtubeId}`);

  await expect(
    page.getByText("This video is on the server but not on this device yet."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Download" }).click();

  await expect(page.getByRole("tab", { name: "Bookmarks (3)" })).toBeVisible();
  await expect(page.getByTestId("sync-status")).toHaveAttribute(
    "data-sync-state",
    "synced",
  );
});
