import { expect } from "@playwright/test";
import { login, pullVideo, SEED_YOUTUBE_ID, setupDb, test } from "./helper.ts";

test("video card shows thumbnail and channel, clicking navigates to viewer", async ({
  page,
}) => {
  await setupDb({ seed: true });
  await login(page);

  const card = page.getByRole("link", {
    name: /cloud palace/,
  });
  await expect(card).toBeVisible();
  const thumbnail = card.locator("img");
  await expect(thumbnail).toBeVisible();
  await expect(thumbnail).toHaveAttribute(
    "src",
    /img\.youtube\.com\/vi\/.+\/mqdefault\.jpg/,
  );
  await expect(card.locator("p", { hasText: "Billlie" })).toBeVisible();

  await card.click();
  await expect(page).toHaveURL(/\/videos\/.+/);
});

test("cancel then confirm delete video", async ({ page }) => {
  await setupDb({ seed: true });
  await login(page);

  const card = page.getByRole("link", { name: /cloud palace/ });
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
  await setupDb({ seed: true });
  await login(page);

  await pullVideo(page, SEED_YOUTUBE_ID);

  await page.route("**/api/videos/deleteVideo", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ json: { message: "Server error" } }),
    }),
  );
  page.once("dialog", (dialog) => dialog.accept());
  const card = page.getByTestId(`video-card-${SEED_YOUTUBE_ID}`);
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

test("archive hides a video, also while the server can't be reached", async ({
  page,
}) => {
  await setupDb({ seed: true });
  await login(page);
  await pullVideo(page, SEED_YOUTUBE_ID);

  const card = page.getByTestId(`video-card-${SEED_YOUTUBE_ID}`);
  const showArchived = page.getByTestId("show-archived");
  await card.getByTestId("video-card-menu").click();
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  await expect(card).not.toBeVisible();
  await expect(showArchived).toHaveAccessibleName("Show 1 archived video");

  // The list falls back to the local index, which keeps the flag. The clock
  // skips the query's retries.
  await page.clock.install();
  await page.route("**/api/videos/listVideos", (route) => route.abort());
  await page.reload();
  await expect(async () => {
    await page.clock.fastForward(4000);
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 100 });
  }).toPass({ intervals: [100] });
  await expect(showArchived).toBeVisible();
  await expect(card).not.toBeVisible();
  await showArchived.click();
  await card.getByTestId("video-card-menu").click();
  await expect(
    page.getByRole("menuitem", { name: /^Unarchive/ }),
  ).toBeDisabled();

  await page.unroute("**/api/videos/listVideos");
  await page.reload();
  await showArchived.click();
  await card.getByTestId("video-card-menu").click();
  await page.getByRole("menuitem", { name: /^Unarchive/ }).click();
  await expect(showArchived).not.toBeVisible();
  await expect(card).toBeVisible();
});

test("layout starts as a list on a phone and remembers the switch", async ({
  page,
}) => {
  await setupDb({ seed: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);

  const card = page.getByRole("link", { name: /cloud palace/ });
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
  await setupDb({ seed: true });
  await login(page);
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
