import { expect } from "@playwright/test";
import {
  createBookmarkAt,
  gotoVideoList,
  openPanelWithTracks,
  test,
} from "../ext/helper";
import { expectPlayingFrom, REAL_VIDEO } from "./helper";

test.use({ mockYouTube: false });

test("the extension shows, plays, and bookmarks a real video's captions", async ({
  context,
  page,
  extensionId,
}) => {
  // Open the caption panel on the real watch page with Korean and English
  const { ytPage, host } = await openPanelWithTracks(context, {
    youtubeId: REAL_VIDEO.youtubeId,
  });
  const columns = host.locator("[data-index='0'] [data-side]");
  await expect(columns).toHaveCount(2);
  await expect(columns.nth(0)).not.toBeEmpty();
  await expect(columns.nth(1)).not.toBeEmpty();

  // Clicking a row plays YouTube's own video from the row's start
  const row = host.locator("[data-index='5']");
  // The row's time label, such as `0:12 – 0:15`, gives its start in whole seconds
  const label = await row.locator("text=/\\d+:\\d{2} – /").textContent();
  const [minutes, seconds] = label!.split(" – ")[0].split(":").map(Number);
  await row.click();
  await expectPlayingFrom(
    ytPage.locator("video").first(),
    minutes * 60 + seconds,
  );

  // A bookmark adds the video to the extension's video list
  await createBookmarkAt(host, { index: 0, start: 0, end: 2 });
  await expect(host.getByRole("tab", { name: "Bookmarks (1)" })).toBeVisible();
  await gotoVideoList(page, extensionId);
  await page.bringToFront();
  const card = page.getByTestId(`video-card-${REAL_VIDEO.youtubeId}`);
  await expect(card).toContainText(REAL_VIDEO.title);
  await expect(card.getByRole("img", { name: "1 bookmark" })).toBeVisible();
});
