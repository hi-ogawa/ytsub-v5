import { expect, test } from "@playwright/test";
import { login, pullVideo, SEED_YOUTUBE_ID, setupDb } from "./helper.ts";
import { mockYouTubePlayer } from "./youtube-player-mock.ts";

test.use({ hasTouch: true });

test("dropdown toggles on tap but not on a scroll that starts on its trigger", async ({
  page,
}) => {
  await setupDb({ seed: true });
  await mockYouTubePlayer(page);
  await login(page);
  await pullVideo(page, SEED_YOUTUBE_ID);
  await page.goto(`/videos/${SEED_YOUTUBE_ID}`);

  const trigger = page.getByTitle("Settings");
  const menu = page.getByRole("menu");
  const box = (await trigger.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.synthesizeScrollGesture", {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    yDistance: -200,
    gestureSourceType: "touch",
  });
  await expect(menu).not.toBeVisible();

  await trigger.tap();
  await expect(menu).toBeVisible();
  // The menu is non-modal, so a tap outside also reaches what's under it. The
  // middle of the header has nothing to tap.
  await page.getByRole("banner").tap();
  await expect(menu).not.toBeVisible();

  // A tap on the trigger of an open menu closes it, rather than closing and
  // reopening it.
  await trigger.tap();
  await expect(menu).toBeVisible();
  await trigger.tap();
  await expect(menu).not.toBeVisible();
});
