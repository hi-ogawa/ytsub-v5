import path from "node:path";
import { test as baseTest, chromium, expect } from "@playwright/test";
import { State } from "ts-fsrs";
import { PLAYER_URL } from "../../src/extension/lib/framed-player.ts";
import { gotoVideoList, login } from "../ext/helper";
import {
  addCards,
  createRpcClient,
  getVideoBookmarks,
  pullVideo,
  SEED_YOUTUBE_ID,
  setupDb,
} from "../helper";

// The extension's own e2e tests mock YouTube, so this one launches it without
const test = baseTest.extend({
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

test("the extension's study page plays a YouTube embed through the player page", async ({
  context,
  page,
}) => {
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
});
