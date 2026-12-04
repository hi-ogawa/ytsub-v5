import { expect, test } from "@playwright/test";
import { callApi, login, setupDb } from "./helper.ts";
import { mockYouTubePlayer } from "./youtube-player-mock.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("create, edit, and delete a deck", async ({ page }) => {
  // The deck list loads the player ahead of a review
  await mockYouTubePlayer(page);
  await login(page);
  await page.goto("/decks");
  await expect(page.getByText("No decks yet")).toBeVisible();

  await page.getByRole("button", { name: "New deck" }).click();
  await page.getByLabel("Name").fill("Korean");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/decks\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "Korean" })).toBeVisible();
  const options = page.getByRole("definition");
  await expect(options).toHaveText(["20", "200", "90%", "1m 10m", "10m"]);
  await expect(page.getByLabel("New 0")).toBeVisible();

  // Two new cards, so that a limit of one shows in the counts
  const deckId = new URL(page.url()).pathname.split("/").at(-1)!;
  const videos = await callApi(page.request, "videos/listVideos", {});
  const bookmarks = await callApi(page.request, "bookmarks/listBookmarks", {
    videoId: videos.items[0].id,
    limit: 2,
  });
  await callApi(page.request, "cards/createCards", {
    deckId,
    bookmarkIds: bookmarks.items.map((item: { id: string }) => item.id),
  });
  await page.reload();
  await expect(page.getByLabel("New 2")).toBeVisible();

  await page.getByRole("button", { name: "Edit deck" }).click();
  await page.getByLabel("Name").fill("Songs");
  await page.getByLabel("New per day").fill("1");
  await page.getByLabel("Reviews per day").fill("50");
  await page.getByLabel("Learning steps", { exact: true }).fill("5m 1h 1d");
  await page.getByLabel("Relearning steps").fill("");
  await page.getByLabel("Desired retention").fill("85");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();
  await expect(options).toHaveText(["1", "50", "85%", "5m 1h 1d", "None"]);
  await expect(page.getByLabel("New 1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Review" })).toHaveAttribute(
    "href",
    `/decks/${deckId}/review`,
  );

  await page.getByRole("banner").getByRole("link", { name: "Decks" }).click();
  await expect(page).toHaveURL("/decks");
  const deckLink = page.getByRole("link", { name: /Songs/ });
  await expect(deckLink.getByLabel("New 1")).toBeVisible();

  await page.getByRole("link", { name: "Manage deck" }).click();
  await expect(page).toHaveURL(`/decks/${deckId}`);
  await page.getByRole("button", { name: "Edit deck" }).click();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain(
      "Its cards and their review history are deleted for good",
    );
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Delete deck" }).click();
  await expect(page).toHaveURL("/decks");
  await expect(page.getByText("No decks yet")).toBeVisible();
});
