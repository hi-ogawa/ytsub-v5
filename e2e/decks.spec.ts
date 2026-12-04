import { expect, test } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { getDayRange } from "../src/lib/scheduling.ts";
import { callApi, login, setServerCardState, setupDb } from "./helper.ts";
import { mockYouTubePlayer } from "./youtube-player-mock.ts";

const OVERDUE = "2026-01-01T00:00:00.000Z";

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

test("open a deck's stats", async ({ page }) => {
  await mockYouTubePlayer(page);
  await login(page);
  const deck = await callApi(page.request, "decks/createDeck", {
    name: "Korean",
  });
  const videos = await callApi(page.request, "videos/listVideos", {});
  const bookmarks = await callApi(page.request, "bookmarks/listBookmarks", {
    videoId: videos.items[0].id,
    limit: 3,
  });
  const cards = await callApi(page.request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds: bookmarks.items.map((item: { id: string }) => item.id),
  });
  // Reviews of the first card while it's new and then twice in review, which
  // leave it overdue, so it counts as today
  for (const { rating, state } of [
    { rating: Rating.Easy, state: State.New },
    { rating: Rating.Good, state: State.Review },
    { rating: Rating.Again, state: State.Review },
  ]) {
    await setServerCardState(cards.created[0].id, { state, due: OVERDUE });
    await callApi(page.request, "cards/reviewCard", {
      id: cards.created[0].id,
      rating,
      dayRange: getDayRange(new Date()),
    });
  }
  await setServerCardState(cards.created[0].id, {
    state: State.Review,
    due: OVERDUE,
  });

  await page.goto(`/decks/${deck.id}`);
  await page.getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(`/decks/${deck.id}/stats`);
  await expect(
    page.getByText("3 cards: 2 new, 0 learning, 1 review"),
  ).toBeVisible();

  const dueChart = page.getByRole("region", {
    name: "Due in the next 30 days",
  });
  const dueSummary = dueChart.getByTestId("chart-summary");
  await expect(dueSummary).toHaveText(
    "1 today, then about 0 a day over the next week",
  );
  // Pointing at a bar shows its day above the chart
  await expect(dueChart.getByRole("button")).toHaveCount(30);
  await dueChart.getByRole("button", { name: "Today: 1" }).hover();
  await expect(dueSummary).toHaveText("Today: 1");
  await dueChart.getByRole("button").nth(1).hover();
  await expect(dueSummary).toHaveText(/^\w+, \w+ \d+: 0$/);
  await page.getByRole("heading", { name: "Stats" }).hover();
  await expect(dueSummary).toContainText("1 today");

  const reviewChart = page.getByRole("region", { name: "Last 30 days" });
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "About 0 reviews a day, on 1 of 30 days",
  );
  await reviewChart.getByRole("button", { name: "Today" }).hover();
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "Today: 3 (2 review, 1 new, 0 learning)",
  );
  await expect(page.getByText("Retention 50%, target 90%")).toBeVisible();
  await expect(page.getByText("Remembered in 1 of 2 reviews")).toBeVisible();

  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Decks" })).toHaveAttribute(
    "href",
    "/decks",
  );
  await header.getByRole("link", { name: "Korean" }).click();
  await expect(page).toHaveURL(`/decks/${deck.id}`);
});
