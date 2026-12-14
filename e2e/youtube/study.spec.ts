import { expect } from "@playwright/test";
import { State } from "ts-fsrs";
import { PLAYER_URL } from "../../src/extension/lib/framed-player.ts";
import { gotoVideoList, login, test } from "../ext/helper";
import { addCards, DEFAULT_TRACK_FIELDS } from "../helper";

/** Billlie's "cloud palace", a real video that allows embedding */
const REAL_YOUTUBE_ID = "7GU_VQfgMT0";

// The helper's YouTube mock would block the real embed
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
