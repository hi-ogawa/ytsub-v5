import { expect, test } from "@playwright/test";
import {
  createRpcClient,
  DEFAULT_TRACK_FIELDS,
  pullVideo,
  registerUser,
} from "../helper";
import { expectPlayingFrom, REAL_VIDEO } from "./helper";

test("the web viewer plays a real YouTube embed", async ({ page }) => {
  // A server copy of the real video, with one row at 60 s
  const rpc = createRpcClient(page.request);
  await registerUser(rpc);
  await rpc.videos.importVideo({
    video: {
      youtubeId: REAL_VIDEO.youtubeId,
      title: REAL_VIDEO.title,
      channelName: REAL_VIDEO.channelName,
      ...DEFAULT_TRACK_FIELDS,
    },
    captions: [{ idx: 0, begin: 60, end: 62, text1: "row", text2: "row" }],
  });

  // Pull it and open it in the viewer, which embeds YouTube's player
  await page.goto("/");
  await pullVideo(page, REAL_VIDEO.youtubeId);
  await page.goto(`/videos/${REAL_VIDEO.youtubeId}`);
  const embed = page.frameLocator("iframe[src*='youtube.com/embed']");
  const video = embed.locator("video");
  await expect(video).toBeAttached();

  // The embed's own player answers with the state the IFrame API reports to the app
  const getPlayerState = () =>
    embed
      .locator("#movie_player")
      .evaluate((element) =>
        (element as unknown as { getPlayerState(): number }).getPlayerState(),
      );
  const isPaused = () =>
    video.evaluate((element: HTMLVideoElement) => element.paused);
  const getCurrentTime = () =>
    video.evaluate((element: HTMLVideoElement) => element.currentTime);

  // k plays the embed from the start, and pauses it
  await page.keyboard.press("k");
  await expectPlayingFrom(video, 0);
  // k pauses only while the player reports playing (1), not while it buffers
  await expect.poll(getPlayerState).toBe(1);
  await page.keyboard.press("k");
  await expect.poll(isPaused).toBe(true);

  // Clicking the row seeks the embed to its start. In headless Chromium the
  // real player stays buffering after a seek this far ahead, so playback from
  // there isn't asserted.
  await page.locator("[data-index='0']").click();
  await expect.poll(getCurrentTime).toBe(60);
});
