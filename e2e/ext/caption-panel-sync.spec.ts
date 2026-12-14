import { expect } from "@playwright/test";
import {
  addBookmarks,
  createCheckpoint,
  createVideoData,
  editOnServer,
} from "../helper";
import {
  createBookmarkAt,
  gotoVideoList,
  login,
  openPanelWithTracks,
  seedChromeStorage,
  SERVER_URL,
  test,
} from "./helper";

test("upload from the panel header, then open the video list", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);

  const { host, youtubeId } = await openPanelWithTracks(context);

  // A video without bookmarks isn't in the video index yet
  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "empty");

  // A local edit turns the status into upload without a server check
  await createBookmarkAt(host, { index: 0, start: 0, end: 5 });
  await expect(status).toHaveAttribute("data-sync-state", "push");
  await status.hover();
  await expect(host.getByRole("tooltip")).toHaveText("Upload: click to upload");
  const checkpoint = createCheckpoint();
  await status.click();
  await expect(status).toHaveAttribute("data-sync-state", "synced");
  checkpoint("push synced");

  const videoListPromise = context.waitForEvent("page");
  await host.getByTitle("Settings").click();
  await host.getByRole("menuitem", { name: "Open video list" }).click();
  const videoList = await videoListPromise;
  await expect(
    videoList
      .getByTestId(`video-card-${youtubeId}`)
      .getByTestId("video-sync-badge"),
  ).toHaveAttribute("data-sync-status", "synced");
});

test("upload a video without bookmarks from the panel header", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);

  const { host, youtubeId } = await openPanelWithTracks(context);

  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "empty");
  const checkpoint = createCheckpoint();
  await status.click();
  await expect(status).toHaveAttribute("data-sync-state", "synced");
  checkpoint("push synced");

  // Pushing added the video to the list
  await page.reload();
  await expect(
    page.getByTestId(`video-card-${youtubeId}`).getByTestId("video-sync-badge"),
  ).toHaveAttribute("data-sync-status", "synced");
});

test("download from the panel header replaces captions and bookmarks in place", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);
  const video = await addBookmarks(rpc, 3);

  const { host } = await openPanelWithTracks(context, {
    youtubeId: video.youtubeId,
  });
  await expect(
    host.getByRole("tab", { name: "Bookmarks", exact: true }),
  ).toBeVisible();

  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "pull");
  const checkpoint = createCheckpoint();
  await status.click();
  await expect(status).toHaveAttribute("data-sync-state", "synced");
  checkpoint("pull synced");

  await expect(host.getByRole("tab", { name: "Bookmarks (3)" })).toBeVisible();
});

test("a bookmark added after pulling a video without bookmarks uploads on its own", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);
  const data = createVideoData([["row-0", "row-0"]]);
  await rpc.videos.importVideo(data);

  const { host } = await openPanelWithTracks(context, {
    youtubeId: data.video.youtubeId,
  });

  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "pull");
  await status.click();
  await expect(status).toHaveAttribute("data-sync-state", "synced");

  await createBookmarkAt(host, { index: 0, start: 0, end: 5 });
  await expect
    .poll(async () => {
      const session = await rpc.videos.getFullSession({
        youtubeId: data.video.youtubeId,
      });
      return session!.bookmarks.length;
    })
    .toBe(1);
  await expect(status).toHaveAttribute("data-sync-state", "synced");
});

test("shows conflict when local bookmarks and server data both exist", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);
  const video = await addBookmarks(rpc, 1);

  const { host } = await openPanelWithTracks(context, {
    youtubeId: video.youtubeId,
  });
  await createBookmarkAt(host, { index: 0, start: 0, end: 5 });

  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "conflict");

  // The video list resolves the conflict
  const videoListPromise = context.waitForEvent("page");
  await status.click();
  const videoList = await videoListPromise;
  await expect(
    videoList
      .getByTestId(`video-card-${video.youtubeId}`)
      .getByTestId("video-sync-badge"),
  ).toHaveAttribute("data-sync-status", "conflict");
});

test("signed out, the panel's sync status opens the video list to sign in", async ({
  context,
}) => {
  await seedChromeStorage(context, { serverUrl: SERVER_URL });
  const { host } = await openPanelWithTracks(context);
  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "unauthenticated");

  const videoListPromise = context.waitForEvent("page");
  await status.click();
  const videoList = await videoListPromise;
  await expect(videoList.getByTestId("sign-in")).toBeVisible();
});

test("a failed push shows its error under the panel header", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);

  const { host } = await openPanelWithTracks(context);
  await createBookmarkAt(host, { index: 0, start: 0, end: 5 });

  const status = host.getByTestId("sync-status");
  await expect(status).toHaveAttribute("data-sync-state", "push");

  // The background reads the server URL on each call, so the push can't reach the server
  await seedChromeStorage(context, { serverUrl: "http://127.0.0.1:9" });
  await status.click();
  await expect(host.getByTestId("sync-error")).toContainText("Upload failed");
  await expect(status).toHaveAttribute("data-sync-state", "push");
});

test("an edit after another device's push stops at conflict without uploading", async ({
  context,
  page,
  extensionId,
  rpc,
}) => {
  await gotoVideoList(page, extensionId);
  await login(page, rpc);

  const { host, youtubeId } = await openPanelWithTracks(context);
  await createBookmarkAt(host, { index: 0, start: 0, end: 5 });
  const status = host.getByTestId("sync-status");
  await status.click();
  await expect(status).toHaveAttribute("data-sync-state", "synced");

  // Another device pushes while this tab keeps focus, so nothing re-checks
  // until the edit
  await editOnServer(rpc, youtubeId);
  await createBookmarkAt(host, { index: 1, start: 0, end: 5 });
  await expect(status).toHaveAttribute("data-sync-state", "conflict");
  await expect(host.getByTestId("sync-error")).toHaveCount(0);
  const session = await rpc.videos.getFullSession({ youtubeId });
  expect(session!.bookmarks).toHaveLength(1);
});
