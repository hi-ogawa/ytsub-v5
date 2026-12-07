import path from "node:path";
import { test as baseTest, chromium, expect } from "@playwright/test";
import { State } from "ts-fsrs";
import { PLAYER_URL } from "../../src/extension/lib/framed-player.ts";
import {
  addCards,
  createRpcClient,
  expectStudyCounts,
  getVideoBookmarks,
  pullVideo,
  SEED_YOUTUBE_ID,
  setupDb,
} from "../helper";
import { mockYouTubePlayer } from "../youtube-player-mock";
import { gotoVideoList, login, test } from "./helper";

test("study a card in the extension through the player page", async ({
  page,
  extensionId,
}) => {
  await setupDb({ seed: true });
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
  await login(page);
  // The study page reads the card's bookmark from the extension's storage
  await pullVideo(page, SEED_YOUTUBE_ID);

  const { token } = await createRpcClient(page.request).auth.login({
    username: "dev",
    password: "devpassword",
  });
  const rpc = createRpcClient(page.request, { token });
  const [bookmark] = await getVideoBookmarks(rpc, {
    youtubeId: SEED_YOUTUBE_ID,
    limit: 1,
  });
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
  await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();

  // The player page passes the cue and the reveal's play to YouTube's player
  await player.makeReady();
  await expect
    .poll(async () => (await player.getLastCue())?.videoId)
    .toBe(SEED_YOUTUBE_ID);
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
    `https://www.youtube.com/watch?v=${SEED_YOUTUBE_ID}&t=${lineStart}s`,
  );

  // Easy graduates the only card past today
  await page.getByRole("button", { name: "Easy" }).click();
  await expect(page.getByTestId("study-finished")).toBeVisible();

  // Signing out leaves the deck pages
  await page.getByTestId("header-menu").click();
  await page.getByTestId("sign-out").click();
  await expect(page).toHaveURL(`${appUrl}#/login`);
});

// The helper's context mocks YouTube, so this test launches the extension
// without it
const realYouTubeTest = baseTest.extend({
  context: async ({}, use) => {
    const extensionPath = path.resolve("dist/extension");
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
    await use(context);
    await context.close();
  },
});

realYouTubeTest(
  "the extension's study page plays a real YouTube embed through the player page",
  { tag: "@youtube" },
  async ({ context, page }) => {
    await setupDb({ seed: true });
    let [serviceWorker] = context.serviceWorkers();
    serviceWorker ??= await context.waitForEvent("serviceworker");
    const extensionId = serviceWorker.url().split("/")[2];

    await gotoVideoList(page, extensionId);
    await login(page);
    await pullVideo(page, SEED_YOUTUBE_ID);
    const { token } = await createRpcClient(page.request).auth.login({
      username: "dev",
      password: "devpassword",
    });
    const rpc = createRpcClient(page.request, { token });
    const [bookmark] = await getVideoBookmarks(rpc, {
      youtubeId: SEED_YOUTUBE_ID,
      limit: 1,
    });
    const deck = await rpc.decks.createDeck({ name: "Korean" });
    await addCards(rpc, {
      deckId: deck.id,
      cards: [{ bookmarkId: bookmark.id, state: State.New }],
    });

    await page.goto(
      `chrome-extension://${extensionId}/app.html#/decks/${deck.id}/study`,
    );
    await expect(page.getByText(bookmark.text, { exact: true })).toBeVisible();
    const embed = page
      .frameLocator(`iframe[src='${PLAYER_URL}']`)
      .frameLocator("iframe[src*='youtube.com/embed']");
    await expect(embed.locator("video")).toBeAttached();
    await page.getByRole("button", { name: "Show answer" }).click();

    await expect
      .poll(() =>
        embed.locator("video").evaluate((video: HTMLVideoElement) => ({
          playing: !video.paused && video.currentTime > 0,
          muted: video.muted,
        })),
      )
      .toEqual({ playing: true, muted: false });
  },
);
