import { expect } from "@playwright/test";
import { Rating, State } from "ts-fsrs";
import { HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
import {
  addBookmarks,
  addCards,
  editOnServer,
  expectStudyCounts,
  getReviewLogs,
  pullVideo,
  readClipboard,
  registerUser,
  selectCaptionText,
  test,
} from "./helper.ts";

test("study cards from two videos from the deck list", async ({
  page,
  player,
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 1);
  const otherVideo = await addBookmarks(rpc, 1);
  const [bookmark] = video.bookmarks;
  const [otherBookmark] = otherVideo.bookmarks;
  await page.goto("/");
  // The study page reads each card's bookmark from this device
  await pullVideo(page, video.youtubeId);
  await pullVideo(page, otherVideo.youtubeId);

  // New cards come in the order they were created
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [
      { bookmarkId: bookmark.id, state: State.New },
      { bookmarkId: otherBookmark.id, state: State.New },
    ],
  });

  await page.getByTestId("header-menu").click();
  await page.getByRole("menuitem", { name: "Decks" }).click();
  await expect(page).toHaveURL("/decks");
  const deckLink = page.getByRole("link", { name: /Korean/ });
  await expectStudyCounts(deckLink, { new: 2, learning: 0, review: 0 });
  await deckLink.click();

  await expect(page).toHaveURL(`/decks/${deck.id}/study`);
  // Only the study page has counts in its header. The deck list, which can
  // still be on screen here, has the same counts in its rows.
  const header = page.getByRole("banner");
  await expectStudyCounts(header, { new: 2, learning: 0, review: 0 });
  await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();

  // A reveal before the player is ready, as on a phone right after the study
  // page opens, shows the back at once and plays the line when the player arrives
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(bookmark.translation)).toBeVisible();
  expect(await player.getPlayCount()).toBe(0);
  await player.makeReady();
  await expect.poll(() => player.getPlayCount()).toBe(1);
  // k pauses and resumes on the back
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(false);
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(true);
  // Only the card's row links to the watch page
  const viewerLink = page.getByTitle("Open in viewer");
  await expect(viewerLink).toHaveCount(1);
  await expect(page.locator("[data-index]", { has: viewerLink })).toContainText(
    bookmark.text,
  );
  // A phone may block that play, which comes after the tap, so the cue waits at
  // the card's line for the next play
  const lineStart = new URL(
    (await viewerLink.getAttribute("href"))!,
    page.url(),
  ).searchParams.get("t");
  const firstCue = (await player.getLastCue())!;
  expect(String(Math.floor(firstCue.startSeconds!))).toBe(lineStart);

  // Each rating says when the card comes back. Easy skips the deck's steps for
  // an interval in days, which fuzz varies between runs.
  await expect(page.getByTestId("rating-bar").getByRole("button")).toHaveText([
    "Again 1m",
    "Hard 5.5m",
    "Good 10m",
    /^Easy \d+d$/,
  ]);

  // Easy graduates a new card past today. The next card is from another
  // video, which loads into the same player and plays on the reveal.
  await page.getByRole("button", { name: "Easy" }).click();
  // The rating stops the line that was playing
  await expect.poll(() => player.getIsPlaying()).toBe(false);
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await player.getLastCue())?.videoId)
    .toBe(otherVideo.youtubeId);
  // k does nothing on the front, and Enter shows the answer
  await page.keyboard.press("k");
  await page.keyboard.press("Enter");
  await expect(page.getByText(otherBookmark.translation)).toBeVisible();
  expect(await player.getPlayCount()).toBe(3);

  // Enter rates Good, which keeps a new card learning, so it comes back
  await page.keyboard.press("Enter");
  await expectStudyCounts(header, { new: 0, learning: 1, review: 0 });
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();

  // Easy, pressed as 4, graduates that last card too and finishes the deck
  await page.keyboard.press("Enter");
  await page.keyboard.press("4");
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // Undo brings it back on its front, and only the last rating can be undone
  const undoButton = page.getByRole("button", { name: "Undo" });
  await undoButton.click();
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await expectStudyCounts(header, { new: 0, learning: 1, review: 0 });
  await expect(undoButton).toBeHidden();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // Ctrl+Z undoes too, as the header's button does
  await page.keyboard.press("ControlOrMeta+z");
  await expect(
    page.getByText(otherBookmark.text, { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("4");
  await expect(
    page.getByText("You've finished this deck for now"),
  ).toBeVisible();

  // The finished screen and the header each have a link back
  const finished = page.getByTestId("study-finished");
  await finished.getByRole("link", { name: "Back to decks" }).click();
  await expectStudyCounts(deckLink, { new: 0, learning: 0, review: 0 });
  await deckLink.click();
  await header.getByRole("link", { name: "Back to decks" }).click();
  await expect(page).toHaveURL("/decks");
});

test("the finish screen says when the next learning card comes back", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const deck = await rpc.decks.createDeck({ name: "Learning later" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [
      { state: State.Learning, due: 32 * MINUTE_MS },
      { state: State.Relearning, due: 2 * HOUR_MS },
    ],
  });
  // The day rolls over twelve hours from now, so the cards due within the
  // next few hours are due today
  await page.addInitScript(() => {
    globalThis.__e2e_rolloverHour = (new Date().getHours() + 12) % 24;
  });

  // The next card comes back once it's within the 20 minute learn-ahead limit
  await page.goto(`/decks/${deck.id}/study`);
  await expect(page.getByTestId("study-finished")).toContainText(
    "2 learning cards come back later today, the next in 12 minutes.",
  );
});

test("a card whose video isn't on this device pulls it from the study page", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const { bookmarkIds, bookmarks } = await addBookmarks(rpc, 1);
  const deck = await rpc.decks.createDeck({ name: "Not on this device" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ bookmarkId: bookmarkIds[0] }],
  });

  await page.goto(`/decks/${deck.id}/study`);
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(
    page.getByText(bookmarks[0].text, { exact: true }),
  ).toBeVisible();
});

test("a card added on another device pulls this device's stale copy from the study page", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const { videoId, youtubeId } = await addBookmarks(rpc, 1);
  await page.goto("/");
  await pullVideo(page, youtubeId);
  // Another device adds a bookmark, so this device's copy is stale
  const id = crypto.randomUUID();
  await rpc.bookmarks.createBookmarks({
    bookmarks: [{ id, videoId, text: "word0" }],
  });
  const deck = await rpc.decks.createDeck({ name: "Added on another device" });
  await addCards(rpc, { deckId: deck.id, cards: [{ bookmarkId: id }] });

  await page.goto(`/decks/${deck.id}/study`);
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("word0", { exact: true })).toBeVisible();
});

test("a card whose video is stale shows its sync status on the front, which pulls it", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const { youtubeId, bookmarkIds, bookmarks } = await addBookmarks(rpc, 1);
  await page.goto("/");
  await pullVideo(page, youtubeId);
  await editOnServer(rpc, youtubeId);
  const deck = await rpc.decks.createDeck({ name: "Stale" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ bookmarkId: bookmarkIds[0] }],
  });

  await page.goto(`/decks/${deck.id}/study`);
  await expect(
    page.getByText(bookmarks[0].text, { exact: true }),
  ).toBeVisible();
  const syncStatus = page.getByTestId("sync-status");
  await expect(syncStatus).toHaveAttribute("data-sync-state", "pull");
  await syncStatus.click();
  await expect(syncStatus).toHaveAttribute("data-sync-state", "synced");
});

test("a deck that doesn't exist shows its error without retries", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  // Three retries would delay the error by about 7s, past the default timeout
  await page.goto("/decks/unknown/study");
  await expect(page.getByText("Deck unknown not found")).toBeVisible();
});

test("the study page's menu changes the text size the watch page uses", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 1);
  const [bookmark] = video.bookmarks;
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  const deck = await rpc.decks.createDeck({ name: "Text size" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ bookmarkId: bookmark.id, state: State.New }],
  });

  await page.goto(`/decks/${deck.id}/study`);
  const front = page.getByText(bookmark.text, { exact: true });
  await expect(front).toHaveCSS("font-size", "34px");
  // The menu is on the back only
  await expect(page.getByTitle("Settings")).toBeHidden();
  await page.getByRole("button", { name: "Show answer" }).click();
  const caption = page.locator("[data-index] [data-side='0']").first();
  const translation = page.getByText(bookmark.translation);
  await expect(caption).toHaveCSS("font-size", "14px");
  await expect(translation).toHaveCSS("font-size", "14px");

  // The menu stays open while stepping, so the back resizes behind it
  await page.getByTitle("Settings").click();
  await page.getByRole("menuitem", { name: "Larger text" }).click();
  await page.getByRole("menuitem", { name: "Larger text" }).click();
  await expect(caption).toHaveCSS("font-size", "16px");
  await expect(translation).toHaveCSS("font-size", "16px");
  await page.keyboard.press("Escape");

  // The front keeps its size
  await page
    .getByTestId("rating-bar")
    .getByRole("button", { name: "Again" })
    .click();
  await expect(front).toHaveCSS("font-size", "34px");

  // The watch page shares the setting
  await page.goto(`/videos/${video.youtubeId}`);
  await expect(page.locator("[data-index='0'] [data-side='0']")).toHaveCSS(
    "font-size",
    "16px",
  );
});

test("copies reference from the study card back", async ({ page, rpc }) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 2);
  const [bookmark] = video.bookmarks;
  await page.goto("/");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
  await pullVideo(page, video.youtubeId);
  const deck = await rpc.decks.createDeck({ name: "Copy ref" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ bookmarkId: bookmark.id, state: State.New }],
  });

  // Reveal the card back and copy the bookmark reference from the study panel
  await page.goto(`/decks/${deck.id}/study`);
  await page.getByRole("button", { name: "Show answer" }).click();

  const origin = new URL(page.url()).origin;

  await page
    .getByTestId("study-bookmark")
    .getByRole("button", { name: "Copy reference" })
    .click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=1\nbookmark: ${bookmark.text}\ncaption: row-0 ${bookmark.text}`,
  );

  // Copy a neighboring context row's reference from the card back
  const row1 = page.locator("[data-index='1']");
  await row1.hover();
  await row1.getByRole("button", { name: "Copy reference" }).click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=2\nrow-1 ${video.bookmarks[1].text}`,
  );

  // Select unbookmarked text inside the context row and copy the selection-aware reference
  const selectedText = await selectCaptionText(
    row1.locator("[data-side='0'] [data-offset]").last(),
  );
  await row1.getByRole("button", { name: "Copy reference" }).click();
  expect(await readClipboard(page)).toBe(
    `${origin}/videos/${video.youtubeId}?t=2\nselected: ${selectedText}\ncaption: row-1 ${video.bookmarks[1].text}`,
  );
});

test("a review logs the time on the card's front and back", async ({
  page,
  rpc,
}) => {
  await registerUser(rpc);
  const video = await addBookmarks(rpc, 1);
  const [bookmark] = video.bookmarks;
  // The fake clock moves performance.now(), which the timer reads, at real
  // speed, so times are checked as ranges around each skip
  await page.clock.install();
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  const deck = await rpc.decks.createDeck({ name: "Timing" });
  const {
    cardIds: [cardId],
  } = await addCards(rpc, {
    deckId: deck.id,
    cards: [{ bookmarkId: bookmark.id, state: State.New }],
  });
  await page.goto(`/decks/${deck.id}/study`);
  const showAnswer = page.getByRole("button", { name: "Show answer" });

  await expect(showAnswer).toBeVisible();
  await page.clock.fastForward(30_000);
  await showAnswer.click();
  await page.clock.fastForward(50_000);
  // 1 rates Again
  await page.keyboard.press("1");

  // Again brings the same card straight back, timed from its front again
  await expect(showAnswer).toBeVisible();
  await page.clock.fastForward(10_000);
  await showAnswer.click();
  await page.clock.fastForward(20_000);
  await page.keyboard.press("Enter");

  await expect
    .poll(
      async () =>
        (await getReviewLogs(rpc, { deckId: deck.id, cardId })).length,
    )
    .toBe(2);
  const [first, second] = await getReviewLogs(rpc, {
    deckId: deck.id,
    cardId,
  });
  expect(first.rating).toBe(Rating.Again);
  expect(first.frontMs).toBeGreaterThanOrEqual(30_000);
  expect(first.frontMs).toBeLessThan(40_000);
  expect(first.backMs).toBeGreaterThanOrEqual(50_000);
  expect(first.backMs).toBeLessThan(60_000);
  expect(second.rating).toBe(Rating.Good);
  expect(second.frontMs).toBeGreaterThanOrEqual(10_000);
  expect(second.frontMs).toBeLessThan(20_000);
  expect(second.backMs).toBeGreaterThanOrEqual(20_000);
  expect(second.backMs).toBeLessThan(30_000);
});
