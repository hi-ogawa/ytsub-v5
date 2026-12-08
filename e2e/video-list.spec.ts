import { expect } from "@playwright/test";
import {
  addBookmarks,
  createRpcClient,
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
    username: `video-list-${uid()}`,
    password: "testpassword",
  });
});

test("video card shows thumbnail and channel, clicking navigates to viewer", async ({
  page,
}) => {
  const video = await addBookmarks(createRpcClient(page.request), 1);
  await page.goto("/");

  const card = page.getByRole("link", { name: new RegExp(video.title) });
  await expect(card).toBeVisible();
  const thumbnail = card.locator("img");
  await expect(thumbnail).toBeVisible();
  await expect(thumbnail).toHaveAttribute(
    "src",
    `https://img.youtube.com/vi/${video.youtubeId}/mqdefault.jpg`,
  );
  await expect(card.locator("p", { hasText: video.channelName })).toBeVisible();

  await card.click();
  await expect(page).toHaveURL(`/videos/${video.youtubeId}`);
});

test("cancel then confirm delete video", async ({ page }) => {
  const video = await addBookmarks(createRpcClient(page.request), 1);
  await page.goto("/");

  const card = page.getByTestId(`video-card-${video.youtubeId}`);
  await expect(card).toBeVisible();

  const menuTrigger = card.getByTestId("video-card-menu");
  page.once("dialog", (dialog) => dialog.dismiss());
  await menuTrigger.click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await expect(card).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await menuTrigger.click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await expect(card).not.toBeVisible();
});

test("a failed server delete keeps the local copy", async ({ page }) => {
  const video = await addBookmarks(createRpcClient(page.request), 1);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);

  await page.route("**/api/videos/deleteVideo", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ json: { message: "Server error" } }),
    }),
  );
  page.once("dialog", (dialog) => dialog.accept());
  const card = page.getByTestId(`video-card-${video.youtubeId}`);
  await card.getByTestId("video-card-menu").click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();

  await expect(
    page.locator("[data-sonner-toast][data-type='error']"),
  ).toBeVisible();
  // Without the local copy, the card would fall back to the server entry,
  // which shows a pull badge
  await expect(card.getByTestId("video-sync-badge")).toHaveAttribute(
    "data-sync-status",
    "synced",
  );
});

test("archive hides a video until archived videos are shown", async ({
  page,
}) => {
  const video = await addBookmarks(createRpcClient(page.request), 1);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);

  const card = page.getByTestId(`video-card-${video.youtubeId}`);
  const showArchived = page.getByTestId("show-archived");
  await card.getByTestId("video-card-menu").click();
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  await expect(card).not.toBeVisible();
  await expect(showArchived).toHaveText("1 archived");

  await page.reload();
  await expect(showArchived).toBeVisible();
  await expect(card).not.toBeVisible();
  await showArchived.click();
  // Archiving isn't a content edit, so the video stays in sync
  await expect(card.getByTestId("video-sync-badge")).toHaveAttribute(
    "data-sync-status",
    "synced",
  );
  await card.getByTestId("video-card-menu").click();
  await page.getByRole("menuitem", { name: /^Unarchive/ }).click();
  await expect(showArchived).not.toBeVisible();
  await expect(card).toBeVisible();
});

test("layout starts as a list on a phone and remembers the switch", async ({
  page,
}) => {
  const video = await addBookmarks(createRpcClient(page.request), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const card = page.getByTestId(`video-card-${video.youtubeId}`);
  const listButton = page.getByRole("button", { name: "List" });
  const gridButton = page.getByRole("button", { name: "Grid" });
  await expect(listButton).toHaveAttribute("aria-pressed", "true");
  expect((await card.locator("img").boundingBox())!.width).toBeLessThan(200);

  await gridButton.click();
  await expect(gridButton).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(gridButton).toHaveAttribute("aria-pressed", "true");
  expect((await card.locator("img").boundingBox())!.width).toBeGreaterThan(300);
});

test("a layout switch in one tab reaches the other open tabs", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const other = await context.newPage();
  await other.goto("/");

  // Each tab follows the other, so neither writes its old layout back.
  // Clicks in a background tab can stall, so each tab comes to the front first
  await page.bringToFront();
  await page.getByRole("button", { name: "List" }).click();
  await expect(other.getByRole("button", { name: "List" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await other.bringToFront();
  await other.getByRole("button", { name: "Grid" }).click();
  await expect(page.getByRole("button", { name: "Grid" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
