import { readFile } from "node:fs/promises";
import { expect, type Locator } from "@playwright/test";
import {
  createBookmarkAt,
  createYouTubeId,
  openPanelWithTracks,
  openYouTubeTab,
  test,
} from "./helper";
import { getMockCaptionText, MOCK_ROW_COUNT } from "./youtube-mock";

test("FAB toggles the panel and keeps its state per video across reloads", async ({
  context,
}) => {
  const { ytPage, host, youtubeId } = await openPanelWithTracks(context);
  await expect(host.locator("[data-index='5']")).toBeVisible();
  const row = host.locator("[data-index='0']");
  await expect(row.locator("text=/\\d+:\\d{2} – \\d+:\\d{2}/")).toBeVisible();
  const cols = row.locator("[data-side]");
  await expect(cols).toHaveCount(2);
  await expect(cols.nth(0)).toHaveText(getMockCaptionText("ko", 0));
  await expect(cols.nth(1)).toHaveText(getMockCaptionText("en", 0));

  // The panel reopens with its tracks after a reload
  await ytPage.reload();
  await expect(host.locator("[data-index='0']")).toBeVisible();

  // Another video starts closed, and the first one stays open
  await ytPage.goto(`https://www.youtube.com/watch?v=${createYouTubeId()}`);
  await expect(host.getByTitle("Show captions")).toBeVisible();
  await ytPage.goto(`https://www.youtube.com/watch?v=${youtubeId}`);
  await expect(host.getByTitle("Hide captions")).toBeVisible();

  await host.getByTitle("Hide captions").click();
  await expect(host.locator("[data-index='0']")).not.toBeVisible();
  await ytPage.reload();
  await expect(host.getByTitle("Show captions")).toBeVisible();
});

test("clicking a row seeks to its start and plays, and clicking the current row pauses", async ({
  context,
}) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  const video = ytPage.locator("video");
  const isPaused = () =>
    video.evaluate((element: HTMLVideoElement) => element.paused);
  const getCurrentTime = () =>
    video.evaluate((element: HTMLVideoElement) => element.currentTime);

  const row = host.locator("[data-index='2']");
  await row.click();
  await expect.poll(isPaused).toBe(false);
  expect(await getCurrentTime()).toBe(6);

  await expect(row).toHaveAttribute("aria-current", "true");
  await row.click();
  await expect.poll(isPaused).toBe(true);
  await row.click();
  await expect.poll(isPaused).toBe(false);
});

test("repeat replays a padded window around a row until another row is clicked", async ({
  context,
}) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  const video = ytPage.locator("video");
  const isPaused = () =>
    video.evaluate((element: HTMLVideoElement) => element.paused);
  const getCurrentTime = () =>
    video.evaluate((element: HTMLVideoElement) => element.currentTime);
  // The mock video has no source, so its time moves only when set by hand.
  const setCurrentTime = (time: number) =>
    video.evaluate(
      (element: HTMLVideoElement, t) => (element.currentTime = t),
      time,
    );

  // Row 2 spans 6–8, so its repeat runs 5.7–8.3
  const row = host.locator("[data-index='2']");
  const repeat = row.getByTitle("Repeat");
  await repeat.click();
  await expect(repeat).toHaveAttribute("aria-pressed", "true");
  await expect.poll(isPaused).toBe(false);
  expect(await getCurrentTime()).toBe(5.7);

  // The padding past the end belongs to row 3, but row 2 stays current
  await setCurrentTime(8.1);
  // Row 2 is already current, so wait for the playback loop to see the time
  await ytPage.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await expect(row).toHaveAttribute("aria-current", "true");
  await setCurrentTime(8.3);
  await expect.poll(getCurrentTime).toBe(5.7);

  await host.locator("[data-index='3']").click();
  await expect(repeat).toHaveAttribute("aria-pressed", "false");
  expect(await getCurrentTime()).toBe(8);
});

test("track selection: default empty, select tracks, switch language", async ({
  context,
}) => {
  const { ytPage } = await openYouTubeTab(context);
  const host = ytPage.locator("#zamak-host");
  await host.getByTestId("caption-fab").click();

  const selects = host.getByTestId("track-picker").locator("select");
  await expect(selects.nth(0)).toHaveValue("");
  await expect(selects.nth(1)).toHaveValue("");
  await expect(host.locator("[data-index='0']")).not.toBeVisible();
  await expect(selects.nth(0).locator("option")).toHaveText([
    "None",
    "English",
    "Japanese",
    "Korean",
    "Korean (auto-generated)",
    "Spanish",
  ]);

  await selects.nth(0).selectOption(".ko");
  await selects.nth(1).selectOption(".en");
  await expect(host.locator("[data-index='0']")).toBeVisible();

  const secondColumn = host.locator("[data-index='0'] [data-side='1']");
  await expect(secondColumn).toHaveText(getMockCaptionText("en", 0));
  await selects.nth(1).selectOption(".ja");
  await expect(secondColumn).toHaveText(getMockCaptionText("ja", 0));
});

test("a session's tracks that the list lacks show as options", async ({
  context,
  extensionId,
}) => {
  const { ytPage, host, youtubeId } = await openPanelWithTracks(context);

  // The video has no named Korean track, and English has its own track, so the
  // list builds no translation into it
  const extensionPage = await context.newPage();
  await extensionPage.goto(`chrome-extension://${extensionId}/app.html`);
  await extensionPage.evaluate(async (youtubeId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zamak");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("caption-sessions", "readwrite");
      const store = transaction.objectStore("caption-sessions");
      const request = store.get(youtubeId);
      request.onsuccess = () => {
        store.put({
          ...request.result,
          vssId1: ".ko.FmoQciUtYSc",
          vssId2: ".ko.t.en",
        });
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, youtubeId);

  await ytPage.reload();
  const selects = host.getByTestId("track-picker").locator("select");
  await expect(selects.nth(0)).toBeEnabled();
  await expect(selects.nth(0)).toHaveValue(".ko.FmoQciUtYSc");
  await expect(selects.nth(0).locator("option:checked")).toHaveText("Korean");
  await expect(selects.nth(1)).toHaveValue(".ko.t.en");
  await expect(selects.nth(1).locator("option:checked")).toHaveText(
    "English (translated)",
  );
  const columns = host.locator("[data-index='0'] [data-side]");
  await expect(columns.nth(0)).toHaveAttribute("lang", "ko");
  await expect(columns.nth(1)).toHaveAttribute("lang", "en");
});

test("auto-scroll toggle persists across reload", async ({ context }) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  const autoScrollItem = host.locator("[data-checked]");

  await host.getByTitle("Settings").click();
  await expect(autoScrollItem).toHaveAttribute("data-checked", "true");
  await ytPage.keyboard.press("Escape");
  await expect(host.getByText("Auto-scroll")).not.toBeVisible();

  // The menu stays open when toggling
  await host.getByTitle("Settings").click();
  await host.getByText("Auto-scroll").click();
  await expect(autoScrollItem).toHaveAttribute("data-checked", "false");

  await ytPage.reload();
  await expect(host.locator("[data-index='0']")).toBeVisible();
  await host.getByTitle("Settings").click();
  await expect(autoScrollItem).toHaveAttribute("data-checked", "false");
});

test("text size setting resizes captions and persists across reload", async ({
  context,
}) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  const caption = host.locator("[data-index='0'] [data-side='0']");
  await expect(caption).toHaveCSS("font-size", "14px");
  await expect(caption).toHaveCSS("line-height", "20px");

  // The menu stays open while stepping
  await host.getByTitle("Settings").click();
  await host.getByRole("menuitem", { name: "Larger text" }).click();
  await host.getByRole("menuitem", { name: "Larger text" }).click();
  await expect(caption).toHaveCSS("font-size", "16px");
  // Line height grows with it rather than staying at 20px
  await expect(caption).toHaveCSS("line-height", "22.8571px");

  await ytPage.reload();
  await expect(caption).toHaveCSS("font-size", "16px");

  // The bookmark popover follows it a step smaller, and bookmark cards follow it
  await createBookmarkAt(host, { index: 0, start: 0, end: 5 });
  await host.getByTestId("bookmark-highlight").click();
  await expect(
    host.getByTestId("bookmark-popover").getByText("ko-0a", { exact: true }),
  ).toHaveCSS("font-size", "14px");
  await ytPage.keyboard.press("Escape");
  await host.getByRole("tab", { name: /Bookmarks/ }).click();
  await expect(
    host.locator("[data-bookmark-id]").getByText("ko-0a", { exact: true }),
  ).toHaveCSS("font-size", "16px");
});

test("export downloads the video data", async ({ context }) => {
  const { ytPage, host, youtubeId } = await openPanelWithTracks(context);

  await host.getByTitle("Settings").click();
  const [download] = await Promise.all([
    ytPage.waitForEvent("download"),
    host.getByText("Export video data").click(),
  ]);
  expect(download.suggestedFilename()).toBe(`zamak-video-${youtubeId}.json`);

  const content = await readFile(await download.path(), "utf8");
  const data = JSON.parse(content);
  expect(data).toMatchObject({
    video: {
      youtubeId,
      title: `title-${youtubeId}`,
      channelName: `channel-${youtubeId}`,
      channelId: `channel-id-${youtubeId}`,
      duration: (MOCK_ROW_COUNT + 1) * 2,
    },
    bookmarks: [],
  });
  expect(data.captions).toHaveLength(MOCK_ROW_COUNT);
  expect(data.captions[0]).toEqual({
    idx: 0,
    begin: 2,
    end: 4,
    text1: getMockCaptionText("ko", 0),
    text2: getMockCaptionText("en", 0),
  });
});

test("importing edited exported video data applies the edits", async ({
  context,
}) => {
  const { ytPage, host } = await openPanelWithTracks(context);

  await host.getByTitle("Settings").click();
  const [download] = await Promise.all([
    ytPage.waitForEvent("download"),
    host.getByText("Export video data").click(),
  ]);
  const data = JSON.parse(await readFile(await download.path(), "utf8"));
  data.captions[0].text1 = "edited-0a edited-0b";
  data.bookmarks.push({
    text: "edited-0a",
    captionIdx: 0,
    translation: "translation-0a",
  });

  const dialogs: string[] = [];
  ytPage.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    if (dialog.type() === "prompt") {
      dialog.accept(JSON.stringify(data));
    } else {
      dialog.accept();
    }
  });
  await host.getByTitle("Settings").click();
  await host.getByText("Import video data").click();
  await expect.poll(() => dialogs.at(-1)).toContain("added 1 bookmarks");
  await expect(host.locator("[data-index='0']")).toContainText(
    "edited-0a edited-0b",
  );
  await expect(
    host.locator("[data-index='0']").getByTestId("bookmark-highlight"),
  ).toHaveText("edited-0a");
});

test("panel left edge can be dragged to resize", async ({ context }) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  const panel = host.getByTestId("resizable-panel");
  expect(await getWidth(panel)).toBe(400);

  const handleBox = (await host.getByTestId("resize-handle").boundingBox())!;
  const startX = handleBox.x + handleBox.width / 2;
  const startY = handleBox.y + handleBox.height / 2;
  await ytPage.mouse.move(startX, startY);
  await ytPage.mouse.down();
  await ytPage.mouse.move(startX - 100, startY, { steps: 5 });
  await ytPage.mouse.up();
  expect(await getWidth(panel)).toBe(500);

  await host.getByTitle("Hide captions").click();
  await host.getByTitle("Show captions").click();
  await expect(host.locator("[data-index='0']")).toBeVisible();
  expect(await getWidth(panel)).toBe(500);
});

async function getWidth(locator: Locator) {
  return (await locator.boundingBox())!.width;
}

test("saved session keeps the track dropdowns while tracks load", async ({
  context,
}) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  const { promise: release, resolve: releaseRequest } =
    Promise.withResolvers<void>();
  await context.route(
    "https://www.youtube.com/youtubei/v1/player",
    async (route) => {
      await release;
      await route.fallback();
    },
  );

  // The saved session shows while the player API request is held
  await ytPage.reload();
  await expect(host.locator("[data-index='0']")).toBeVisible();
  const selects = host.getByTestId("track-picker").locator("select");
  await expect(selects.nth(0)).toBeDisabled();
  await expect(selects.nth(0).locator("option:checked")).toHaveText("Korean");
  await expect(selects.nth(1).locator("option:checked")).toHaveText("English");
  await expect(host.getByText("Korean · English")).toHaveCount(0);

  releaseRequest();
  await expect(selects.nth(0)).toBeEnabled();
  await expect(selects.nth(0).locator("option")).not.toHaveCount(2);
});

test("saved captions show when YouTube refuses the player API request", async ({
  context,
}) => {
  const { ytPage, host } = await openPanelWithTracks(context);
  await context.route("https://www.youtube.com/youtubei/v1/player", (route) =>
    route.fulfill({
      json: {
        playabilityStatus: {
          status: "LOGIN_REQUIRED",
          reason: "Sign in to confirm you're not a bot",
        },
      },
    }),
  );

  // The session saved when the tracks were picked loads without YouTube
  await ytPage.reload();
  await expect(host.locator("[data-index='0']")).toBeVisible();
  await expect(host.getByTestId("tracks-error")).toContainText(
    "LOGIN_REQUIRED (Sign in to confirm you're not a bot)",
  );
  await expect(host.getByText("Korean · English")).toBeVisible();

  // A video with nothing saved has only the error to show
  await ytPage.goto(`https://www.youtube.com/watch?v=${createYouTubeId()}`);
  await host.getByTestId("caption-fab").click();
  await expect(host.getByText("LOGIN_REQUIRED")).toBeVisible();
  await expect(host.locator("[data-index]")).toHaveCount(0);
});
