import { expect, type Locator } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { getTodayRange } from "../src/lib/scheduling.ts";
import { DAY_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  addBookmarks,
  addCards,
  createRpcClient,
  expectStudyCounts,
  login,
  setupDb,
  test,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("create, edit, and delete a deck", async ({ page }) => {
  const rpc = createRpcClient(page.request);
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

  // Two new cards, so that a limit of one shows in the deck list's counts
  const deckId = new URL(page.url()).pathname.split("/").at(-1)!;
  await addCards(rpc, {
    deckId,
    cards: [{ state: State.New }, { state: State.New }],
  });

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
  await expect(page.getByRole("link", { name: "Study" })).toHaveAttribute(
    "href",
    `/decks/${deckId}/study`,
  );

  await page.getByRole("banner").getByRole("link", { name: "Decks" }).click();
  await expect(page).toHaveURL("/decks");
  const deckLink = page.getByRole("link", { name: /Songs/ });
  await expectStudyCounts(deckLink, { new: 1, learning: 0, review: 0 });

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
  const rpc = createRpcClient(page.request);
  await login(page);
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [
      // Reviewed today while new and twice in review, and now overdue, so it
      // counts as due today
      {
        ratings: [Rating.Easy, Rating.Good, Rating.Again],
        state: State.Review,
        due: -DAY_MS,
      },
      { state: State.New },
      { state: State.New },
    ],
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
    "1 card today, then about 0 a day over the next week",
  );
  // Pointing at a bar shows its day above the chart
  await expect(dueChart.getByRole("button")).toHaveCount(30);
  await dueChart.getByRole("button", { name: "1 card today" }).hover();
  await expect(dueSummary).toHaveText("1 card today");
  await dueChart.getByRole("button").nth(1).hover();
  await expect(dueSummary).toHaveText(/^0 cards on \w+, \w+ \d+$/);
  await page.getByRole("heading", { name: "Stats" }).hover();
  await expect(dueSummary).toContainText("1 card today");

  const reviewChart = page.getByRole("region", { name: "Last 30 days" });
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "About 0 reviews a day, on 1 of 30 days",
  );
  await reviewChart.getByRole("button", { name: "3 reviews today" }).hover();
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "3 reviews today (2 review, 1 new, 0 learning)",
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

test("deck stats count cards by state and due day", async ({ page }) => {
  const rpc = createRpcClient(page.request);
  await login(page);
  const deck = await rpc.decks.createDeck({ name: "Card stats" });
  // The browser shares this process's time zone, so this is the page's day,
  // which ends `end` milliseconds from now
  const end = Date.parse(getTodayRange().end) - Date.now();
  await addCards(rpc, {
    deckId: deck.id,
    cards: [
      { state: State.Review, due: -40 * DAY_MS },
      { state: State.Learning, due: MINUTE_MS },
      { state: State.Relearning, due: end + MINUTE_MS },
      { state: State.Review, due: end + DAY_MS - MINUTE_MS },
      { state: State.Review, due: end + 29 * DAY_MS - MINUTE_MS },
      { state: State.Review, due: end + 29 * DAY_MS + MINUTE_MS },
      // New cards, though they were due at their creation
      { state: State.New },
      { state: State.New },
    ],
  });

  await page.goto(`/decks/${deck.id}/stats`);
  await expect(
    page.getByText("8 cards: 2 new, 2 learning, 4 review"),
  ).toBeVisible();
  // The overdue card and the one in a minute are today, and the last card is
  // past the 30 days
  const dueChart = page.getByRole("region", {
    name: "Due in the next 30 days",
  });
  await expect
    .poll(() => getBarTotals(dueChart))
    .toEqual([2, 2, ...Array(27).fill(0), 1]);
});

test("deck stats count reviews by day and state, with retention", async ({
  page,
}) => {
  const rpc = createRpcClient(page.request);
  await login(page);
  const deck = await rpc.decks.createDeck({ name: "Review stats" });
  const dayStart = getTodayRange().start;
  const start = Date.parse(dayStart);
  // One card, whose state before each review follows from the ones before it
  const reviews = [
    // Before the 30 days
    { rating: Rating.Easy, time: start - 29 * DAY_MS - MINUTE_MS },
    { rating: Rating.Good, time: start - 29 * DAY_MS + MINUTE_MS },
    { rating: Rating.Again, time: start - 10 * DAY_MS + MINUTE_MS },
    // Relearning counts as learning
    { rating: Rating.Good, time: start - 10 * DAY_MS + 11 * MINUTE_MS },
    { rating: Rating.Hard, time: start - MINUTE_MS },
    { rating: Rating.Good, time: start + MINUTE_MS },
  ];
  const [bookmarkId] = await addBookmarks(rpc, 1);
  await rpc.cards.importCards({
    deckId: deck.id,
    dayStart,
    items: [
      {
        bookmarkId,
        reviews: reviews.map(({ rating, time }) => ({
          rating,
          reviewedAt: new Date(time).toISOString(),
        })),
      },
    ],
  });
  // A new card started today
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ ratings: [Rating.Again], state: State.Learning, due: MINUTE_MS }],
  });

  await page.goto(`/decks/${deck.id}/stats`);
  const reviewChart = page.getByRole("region", { name: "Last 30 days" });
  await expect
    .poll(() => getBarTotals(reviewChart))
    .toEqual([1, ...Array(18).fill(0), 2, ...Array(8).fill(0), 1, 2]);
  const bars = reviewChart.getByRole("button");
  await expect(bars.nth(0)).toHaveAccessibleName(
    /\(1 review, 0 new, 0 learning\)$/,
  );
  await expect(bars.nth(19)).toHaveAccessibleName(
    /\(1 review, 0 new, 1 learning\)$/,
  );
  await expect(bars.nth(28)).toHaveAccessibleName(
    /\(1 review, 0 new, 0 learning\)$/,
  );
  await expect(bars.nth(29)).toHaveAccessibleName(
    "2 reviews today (1 review, 1 new, 0 learning)",
  );
  // Only Again on a card in review counts as forgotten
  await expect(page.getByText("Remembered in 3 of 4 reviews")).toBeVisible();
});

/** The count each bar of a stats chart shows, in order */
async function getBarTotals(chart: Locator) {
  const names = await chart
    .getByRole("button")
    .evaluateAll((bars) => bars.map((bar) => bar.getAttribute("aria-label")!));
  return names.map((name) => Number.parseInt(name));
}
