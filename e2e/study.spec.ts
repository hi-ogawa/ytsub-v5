import { expect } from "@playwright/test";
import { State } from "ts-fsrs";
import {
  addCards,
  createRpcClient,
  createVideoData,
  expectStudyCounts,
  login,
  pullVideo,
  setupDb,
  test,
  type TestRpcClient,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb({ seed: true });
});

test("study cards from two videos from the deck list", async ({
  page,
  player,
}) => {
  const rpc = createRpcClient(page.request);
  await login(page);
  const video = await addVideo(rpc, {
    bookmarks: [{ text: "구름", translation: "cloud" }],
  });
  const otherVideo = await addVideo(rpc, {
    bookmarks: [{ text: "바다", translation: "sea" }],
  });
  const [bookmark] = video.bookmarks;
  const [otherBookmark] = otherVideo.bookmarks;
  await page.reload();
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

test("a deck that doesn't exist shows its error without retries", async ({
  page,
}) => {
  await login(page);
  // Three retries would delay the error by about 7s, past the default timeout
  await page.goto("/decks/unknown/study");
  await expect(page.getByText("Deck unknown not found")).toBeVisible();
});

test("the study page's menu changes the text size the watch page uses", async ({
  page,
}) => {
  const rpc = createRpcClient(page.request);
  await login(page);
  const video = await addVideo(rpc, {
    bookmarks: [{ text: "구름", translation: "cloud" }],
  });
  const [bookmark] = video.bookmarks;
  await page.reload();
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
  await page.getByRole("button", { name: "Again" }).click();
  await expect(front).toHaveCSS("font-size", "34px");

  // The watch page shares the setting
  await page.goto(`/videos/${video.youtubeId}`);
  await expect(page.locator("[data-index='0'] [data-side='0']")).toHaveCSS(
    "font-size",
    "16px",
  );
});

/**
 * Import a made-up video with a caption row for each of `bookmarks`, after a
 * first row without one. A line that starts after 0s keeps the check of the
 * player's cue against the viewer link's `t` from passing on defaults.
 */
async function addVideo(
  rpc: TestRpcClient,
  { bookmarks }: { bookmarks: { text: string; translation: string }[] },
) {
  return await test.step(
    "Add a video",
    async () => {
      const data = createVideoData([
        ["시작", "Start"],
        ...bookmarks.map(({ text }): [string, string] => [
          `${text}를 봐요`,
          "Look at it",
        ]),
      ]);
      const created = bookmarks.map((bookmark, i) => ({
        ...bookmark,
        id: crypto.randomUUID(),
        captionIdx: i + 1,
      }));
      await rpc.videos.importVideo({ ...data, bookmarks: created });
      return { youtubeId: data.video.youtubeId, bookmarks: created };
    },
    { box: true },
  );
}
