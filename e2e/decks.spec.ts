import { expect, type Page } from "@playwright/test";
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
  await expect(
    page.getByText("Today: 0 new · 0 learning · 0 review"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit deck" }).click();
  await expectDeckForm(page, {
    "New per day": "20",
    "Reviews per day": "200",
    "Learning steps": "1m 10m",
    "Relearning steps": "10m",
    "Desired retention": "90",
    "Review order": "due",
    "New card order": "added",
  });
  await page.getByRole("button", { name: "Cancel" }).click();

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
  await expect(
    page.getByText("Today: 1 new · 0 learning · 0 review"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit deck" }).click();
  await expectDeckForm(page, {
    "New per day": "1",
    "Reviews per day": "50",
    "Learning steps": "5m 1h 1d",
    "Relearning steps": "",
    "Desired retention": "85",
    "Review order": "dueDayRandom",
    "New card order": "random",
  });
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("link", { name: "Study" })).toHaveAttribute(
    "href",
    `/decks/${deckId}/study`,
  );

  await page.getByRole("banner").getByRole("link", { name: "Decks" }).click();
  await expect(page).toHaveURL("/decks");
  const deckLink = page.getByRole("link", { name: /Songs/ });
  await expectStudyCounts(deckLink, { new: 1, learning: 0, review: 0 });

  await page.getByRole("link", { name: "Deck stats" }).click();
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

  await page.goto("/decks");
  await page.getByRole("link", { name: "Deck stats" }).click();
  await expect(page).toHaveURL(`/decks/${deck.id}`);
  await expect(
    page.getByText("3 cards: 2 new, 0 learning, 1 review"),
  ).toBeVisible();

  const dueChart = page.getByRole("region", {
    name: "Due in the next 30 days",
  });
  const dueSummary = dueChart.getByTestId("chart-summary");
  await expect(dueSummary).toHaveText(
    "1 card today, then about 0.0 a day over the next week",
  );
  // Pointing at a bar shows its day above the chart
  await expect(dueChart.getByRole("button")).toHaveCount(30);
  await dueChart.getByRole("button", { name: "1 card today" }).hover();
  await expect(dueSummary).toHaveText("1 card today");
  await dueChart.getByRole("button").nth(1).hover();
  await expect(dueSummary).toHaveText(/^0 cards on \w+, \w+ \d+$/);
  await page.getByRole("heading", { name: "Stats" }).hover();
  await expect(dueSummary).toContainText("1 card today");
  await expect(page.getByText("Average load 1.0 reviews a day")).toBeVisible();

  const reviewChart = page.getByRole("region", { name: "Last 30 days" });
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "About 0.1 reviews a day, on 1 of 30 days",
  );
  await reviewChart.getByRole("button", { name: "3 reviews today" }).hover();
  await expect(reviewChart.getByTestId("chart-summary")).toHaveText(
    "3 reviews today (1 new, 0 learning, 2 review)",
  );
  await expect(page.getByText("Retention 50.0%, target 90%")).toBeVisible();
  await expect(page.getByText("Remembered in 1 of 2 reviews")).toBeVisible();
});

/** Matches each field by the start of its label, which also holds a select's chosen option */
async function expectDeckForm(page: Page, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    await expect(page.getByLabel(new RegExp(`^${label}`))).toHaveValue(value);
  }
}
