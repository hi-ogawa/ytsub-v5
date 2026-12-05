import { expect } from "@playwright/test";
import {
  getOffsetFromListCenter,
  login,
  pullVideo,
  SEED_YOUTUBE_ID,
  setupDb,
  test,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("pulled video opens in the viewer with its bookmarks and session-only settings", async ({
  page,
}) => {
  await login(page);
  await pullVideo(page, SEED_YOUTUBE_ID);
  await page.goto(`/videos/${SEED_YOUTUBE_ID}`);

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
  await login(page);
  await pullVideo(page, SEED_YOUTUBE_ID);
  // Row 30 runs from 128.7s to 133.8s
  await page.goto(`/videos/${SEED_YOUTUBE_ID}?t=130`);

  const row = page.locator("[data-index='30']");
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect.poll(() => getOffsetFromListCenter(row)).toBeLessThan(2);
  await expect(page.locator("[data-index='0']")).not.toBeInViewport();
});

test("k plays and pauses the video, also after a click on the player", async ({
  page,
  player,
}) => {
  await login(page);
  await pullVideo(page, SEED_YOUTUBE_ID);
  await page.goto(`/videos/${SEED_YOUTUBE_ID}`);
  await player.makeReady();

  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(true);

  // The click moves focus into the player's iframe, and the page takes it back
  await page.locator("iframe").click();
  await expect(page.locator("iframe")).not.toBeFocused();
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(false);

  // An open menu has the keys to itself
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
