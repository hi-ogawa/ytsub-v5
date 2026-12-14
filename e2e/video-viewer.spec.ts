import { type Page, expect } from "@playwright/test";
import {
  addBookmarks,
  getOffsetFromListCenter,
  pullVideo,
  readClipboard,
  registerUser,
  selectCaptionText,
  test,
} from "./helper.ts";

test("pulled video opens in the viewer with its bookmarks and session-only settings", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 3);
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
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 40);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  // Row 30 runs from 31s to 32s
  await page.goto(`/videos/${video.youtubeId}?t=31.5`);

  const row = page.locator("[data-index='30']");
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect.poll(() => getOffsetFromListCenter(row)).toBeLessThan(2);
  await expect(page.locator("[data-index='0']")).not.toBeInViewport();
});

test("k plays and pauses the video", async ({ page, player, rpc }) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 3);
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

test("server-only video downloads in the viewer", async ({ page, rpc }) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 3);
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

test("copies web viewer reference from caption row, bookmark popover, and bookmarks tab", async ({
  page,
  player,
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 3);
  await page.goto("/");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
  await pullVideo(page, video.youtubeId);
  await page.goto(`/videos/${video.youtubeId}`);
  await player.makeReady();

  const origin = new URL(page.url()).origin;

  // Copy a caption row's reference and check that playback stays paused
  const row1 = page.locator("[data-index='1']");
  await row1.hover();
  await row1.getByRole("button", { name: "Copy reference" }).click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=2\nrow-1 ${video.bookmarks[1].text}`,
  );
  expect(await player.getIsPlaying()).toBe(false);

  // Select unbookmarked text inside the row and copy the selection-aware reference
  const selectedText = await selectCaptionText(
    row1.locator("[data-side='0'] [data-offset]").last(),
  );
  await row1.getByRole("button", { name: "Copy reference" }).click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=2\nselected: ${selectedText}\ncaption: row-1 ${video.bookmarks[1].text}`,
  );

  // Open a bookmark popover and copy its labeled bookmark reference
  const row0 = page.locator("[data-index='0']");
  await row0.getByTestId("bookmark-highlight").click();
  const popover = page.getByTestId("bookmark-popover");
  await popover.getByRole("button", { name: "Copy reference" }).click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=1\nbookmark: ${video.bookmarks[0].text}\ncaption: row-0 ${video.bookmarks[0].text}`,
  );

  // Dismiss the popover covering the Bookmarks tab, then copy from a bookmark card
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Bookmarks (3)" }).click();
  const card = page.locator(`[data-bookmark-id='${video.bookmarkIds[2]}']`);
  await card.getByRole("button", { name: "Copy reference" }).click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=3\nbookmark: ${video.bookmarks[2].text}\ncaption: row-2 ${video.bookmarks[2].text}`,
  );
});

test("an edit on a synced video uploads on its own", async ({ page, rpc }) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 2);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  await page.goto(`/videos/${video.youtubeId}`);
  const status = page.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "synced");

  await deleteBookmarkAt(page, 0);
  await expect
    .poll(async () => {
      const session = await rpc.videos.getFullSession({
        youtubeId: video.youtubeId,
      });
      return session!.bookmarks.map((b) => b.text);
    })
    .toEqual([video.bookmarks[1].text]);
  await expect(status).toHaveAttribute("data-sync-state", "synced");
});

test("an edit made during an upload goes out after it", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 2);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  await page.goto(`/videos/${video.youtubeId}`);
  const status = page.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "synced");

  // The first upload reaches the server, but its response waits until the
  // second edit is saved
  const uploaded = Promise.withResolvers<void>();
  const uploadReleased = Promise.withResolvers<void>();
  await page.route("**/api/videos/importVideo", async (route) => {
    const response = await route.fetch();
    uploaded.resolve();
    await uploadReleased.promise;
    await route.fulfill({ response });
  });
  await deleteBookmarkAt(page, 0);
  await uploaded.promise;
  await deleteBookmarkAt(page, 1);
  uploadReleased.resolve();

  await expect
    .poll(async () => {
      const session = await rpc.videos.getFullSession({
        youtubeId: video.youtubeId,
      });
      return session!.bookmarks.length;
    })
    .toBe(0);
  await expect(status).toHaveAttribute("data-sync-state", "synced");
});

/** Delete the bookmark on a caption row from its popover */
async function deleteBookmarkAt(page: Page, index: number) {
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .locator(`[data-index='${index}']`)
    .getByTestId("bookmark-highlight")
    .click();
  await page
    .getByTestId("bookmark-popover")
    .getByRole("button", { name: "Delete bookmark" })
    .click();
}
