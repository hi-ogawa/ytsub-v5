import { expect } from "@playwright/test";
import { addBookmarks, createRpcClient, setupDb, test, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test("header logo navigates back, logout redirects to login", async ({
  page,
}) => {
  const rpc = createRpcClient(page.request);
  await rpc.auth.register({
    username: `header-${uid()}`,
    password: "testpassword",
  });
  const video = await addBookmarks(rpc, 1);
  await page.goto("/");

  // Logo navigates back to video list
  await page.getByText(video.title).click();
  await expect(page).toHaveURL(`/videos/${video.youtubeId}`);
  await page.getByRole("link", { name: "Zamak" }).click();
  await expect(page).toHaveURL("/");

  // Logout redirects to login
  await page.getByTestId("header-menu").click();
  await page.getByText("Log out").click();
  await expect(page).toHaveURL("/login");
  // Session is cleared — navigating to / redirects back
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("shows toast on mutation error", async ({ page }) => {
  await createRpcClient(page.request).auth.register({
    username: `header-${uid()}`,
    password: "testpassword",
  });
  await page.goto("/");

  // Intercept logout API and return 500
  await page.route("**/api/auth/logout", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ json: { message: "Server error" } }),
    }),
  );

  // Trigger logout
  await page.getByTestId("header-menu").click();
  await page.getByText("Log out").click();

  // Error toast should appear
  const toast = page.locator("[data-sonner-toast][data-type='error']");
  await expect(toast).toBeVisible();
});

test("theme toggle: cycle, persist, and system default", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByTestId("header-menu");
  const theme = page.getByTestId("theme-toggle");

  // Open menu — initial: system
  await menu.click();
  await expect(theme).toHaveAttribute("data-theme", "system");
  await expect(theme).toHaveText(/system/i);

  // system → light → dark (dropdown stays open)
  await theme.click();
  await expect(theme).toHaveAttribute("data-theme", "light");
  await theme.click();
  await expect(theme).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveClass(/dark/);

  // Persists across reload
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  // dark → system, which also persists across reload
  await menu.click();
  await theme.click();
  await expect(theme).toHaveAttribute("data-theme", "system");
  await page.reload();
  await menu.click();
  await expect(theme).toHaveAttribute("data-theme", "system");
});
