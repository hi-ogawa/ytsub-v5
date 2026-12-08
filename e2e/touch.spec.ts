import { expect } from "@playwright/test";
import {
  addBookmarks,
  createRpcClient,
  pullVideo,
  setupDb,
  test,
  uid,
} from "./helper.ts";

test.use({ hasTouch: true });

test("dropdown toggles on tap but not on a scroll that starts on its trigger", async ({
  page,
}) => {
  await setupDb();
  const rpc = createRpcClient(page.request);
  await rpc.auth.register({
    username: `touch-${uid()}`,
    password: "testpassword",
  });
  const video = await addBookmarks(rpc, 1);
  await page.goto("/");
  await pullVideo(page, video.youtubeId);
  await page.goto(`/videos/${video.youtubeId}`);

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
