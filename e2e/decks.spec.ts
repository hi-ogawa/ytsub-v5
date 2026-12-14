import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { DAY_MS } from "../src/utils/date.ts";
import { addCards, expectStudyCounts, registerUser, test } from "./helper.ts";

test("create, edit, and delete a deck", async ({ page, rpc }) => {
  await registerUser(rpc);
  await page.goto("/decks");
  await expect(page.getByText("No decks yet")).toBeVisible();

  await page.getByRole("button", { name: "New deck" }).click();
  await page.getByLabel("Name").fill("Korean");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/decks\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "Korean" })).toBeVisible();
  const options = page.getByRole("definition");
  await expect(options).toHaveText([
    "20",
    "200",
    "90%",
    "1m 10m",
    "10m",
    "Due date",
    "Order added",
  ]);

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
  await page.getByLabel("Review order").selectOption("Due date, then random");
  await page.getByLabel("New card order").selectOption("Random");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();
  await expect(options).toHaveText([
    "1",
    "50",
    "85%",
    "5m 1h 1d",
    "None",
    "Due date, then random",
    "Random",
  ]);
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

test("open a deck's stats", async ({ page, rpc }) => {
  await registerUser(rpc);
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
  await expect(page.getByText("Average load 1 review a day")).toBeVisible();

  const reviewChart = page.getByRole("region", { name: "Last 30 days" });
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "About 0 reviews a day, on 1 of 30 days",
  );
  await reviewChart.getByRole("button", { name: "3 reviews today" }).hover();
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "3 reviews today (1 new, 0 learning, 2 review)",
  );
  // The same reviews by rating, and the choice stays after a reload
  await reviewChart.getByRole("button", { name: "Rating" }).click();
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "Again 33%, Hard 0%, Good 33%, Easy 33%",
  );
  await page.reload();
  await reviewChart.getByRole("button", { name: "3 reviews today" }).hover();
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "3 reviews today (1 again, 0 hard, 1 good, 1 easy)",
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
