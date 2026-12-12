import { expect } from "@playwright/test";
import { State } from "ts-fsrs";
import { PLAYER_URL } from "../../src/extension/lib/framed-player.ts";
import {
  addBookmarks,
  addCards,
  DEFAULT_TRACK_FIELDS,
  expectStudyCounts,
} from "../helper";
import { mockYouTubePlayer } from "../youtube-player-mock";
import { gotoVideoList, login, test } from "./helper";

test("study a card in the extension through the player page", async ({
  page,
  extensionId,
  rpc,
}) => {
  // YouTube's script runs in the player page, which the study page frames
  const player = await mockYouTubePlayer(page, {
    frameSelector: `iframe[src='${PLAYER_URL}']`,
  });
  const appUrl = `chrome-extension://${extensionId}/app.html`;

  // Deck pages need sign-in
  await gotoVideoList(page, extensionId);
  await page.goto(`${appUrl}#/decks`);
  await expect(page).toHaveURL(`${appUrl}#/login`);
  await page.goto(appUrl);
  await login(page, rpc);
  const {
    youtubeId,
    bookmarks: [bookmark],
  } = await addBookmarks(rpc, 1);
  const deck = await rpc.decks.createDeck({ name: "Korean" });
  await addCards(rpc, {
    deckId: deck.id,
    cards: [{ bookmarkId: bookmark.id, state: State.New }],
  });

  await page.getByTestId("header-menu").click();
  await page.getByRole("menuitem", { name: "Decks" }).click();
  await expect(page).toHaveURL(`${appUrl}#/decks`);
  await page.getByRole("link", { name: /Korean/ }).click();
  await expect(page).toHaveURL(`${appUrl}#/decks/${deck.id}/study`);
  const header = page.getByRole("banner");
  await expectStudyCounts(header, { new: 1, learning: 0, review: 0 });
  // The study page reads the card's bookmark from the extension's storage,
  // which downloads the video from the server
  await page.getByRole("button", { name: "Download" }).click();
  await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();

  // The player page passes the cue and the reveal's play to YouTube's player
  await player.makeReady();
  await expect
    .poll(async () => (await player.getLastCue())?.videoId)
    .toBe(youtubeId);
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(bookmark.translation)).toBeVisible();
  await expect.poll(() => player.getPlayCount()).toBe(1);
  // k pauses through the page, and resumes once the page reports the pause
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(false);
  await page.keyboard.press("k");
  await expect.poll(() => player.getIsPlaying()).toBe(true);
  // The extension has no viewer, so the line opens on YouTube
  const lineStart = Math.floor((await player.getLastCue())!.startSeconds!);
  await expect(page.getByTitle("Open in viewer")).toHaveAttribute(
    "href",
    `https://www.youtube.com/watch?v=${youtubeId}&t=${lineStart}s`,
  );

  // Easy graduates the only card past today
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(page.getByTestId("study-finished")).toBeVisible();

  // Signing out leaves the deck pages
  await page.getByTestId("header-menu").click();
  await page.getByTestId("sign-out").click();
  await expect(page).toHaveURL(`${appUrl}#/login`);
});

/** Billlie's "cloud palace", a real video that allows embedding */
const REAL_YOUTUBE_ID = "7GU_VQfgMT0";

// The helper's YouTube mock would block the real embed
test.describe("against real YouTube", { tag: "@youtube" }, () => {
  test.use({ mockYouTube: false });

  test("the extension's study page plays a real YouTube embed through the player page", async ({
    page,
    extensionId,
    rpc,
  }) => {
    await gotoVideoList(page, extensionId);
    await login(page, rpc);
    const bookmark = {
      id: crypto.randomUUID(),
      text: "bookmark-text",
      translation: "bookmark-translation",
      captionIdx: 0,
    };
    await rpc.videos.importVideo({
      video: {
        youtubeId: REAL_YOUTUBE_ID,
        title: "V",
        ...DEFAULT_TRACK_FIELDS,
      },
      captions: [{ idx: 0, begin: 10, end: 12, text1: "row", text2: "row" }],
      bookmarks: [bookmark],
    });
    const deck = await rpc.decks.createDeck({ name: "Korean" });
    await addCards(rpc, {
      deckId: deck.id,
      cards: [{ bookmarkId: bookmark.id, state: State.New }],
    });

    await page.goto(
      `chrome-extension://${extensionId}/app.html#/decks/${deck.id}/study`,
    );
    await page.getByRole("button", { name: "Download" }).click();
    await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();
    const embed = page
      .frameLocator(`iframe[src='${PLAYER_URL}']`)
      .frameLocator("iframe[src*='youtube.com/embed']");
    // The embed appeared in 0.4-1s over 10 runs, and once took over 2s
    await expect(embed.locator("video")).toBeAttached({ timeout: 5000 });
    await page.getByRole("button", { name: "Show answer" }).click();

    await expect
      .poll(() =>
        embed.locator("video").evaluate((video: HTMLVideoElement) => ({
          playing: !video.paused && video.currentTime > 0,
          muted: video.muted,
        })),
      )
      .toEqual({ playing: true, muted: false });
  });
});
