import { expect } from "@playwright/test";
import {
  createVideoData,
  registerUser,
  rpcTest as test,
  type TestRpcClient,
} from "./helper.ts";

test.beforeEach(async ({ rpc }) => {
  await registerUser(rpc);
});

test("a push that only changes bookmarks points them at the stored rows", async ({
  rpc,
}) => {
  const data = createVideoData([
    ["안녕하세요", "Hello"],
    ["감사합니다", "Thank you"],
  ]);
  await rpc.videos.importVideo({
    ...data,
    bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
  });

  await rpc.videos.importVideo({
    ...data,
    bookmarks: [
      { id: crypto.randomUUID(), text: "안녕", captionIdx: 0 },
      { id: crypto.randomUUID(), text: "감사", captionIdx: 1 },
    ],
  });

  const bookmarks = await pullBookmarks(rpc, data.video.youtubeId);
  expect(bookmarks.map((b) => [b.text, b.captionIdx])).toEqual([
    ["안녕", 0],
    ["감사", 1],
  ]);
});

test("a push with changed captions replaces the video's rows", async ({
  rpc,
}) => {
  const data = createVideoData([
    ["안녕하세요", "Hello"],
    ["감사합니다", "Thank you"],
  ]);
  await rpc.videos.importVideo({
    ...data,
    bookmarks: [{ id: crypto.randomUUID(), text: "감사", captionIdx: 1 }],
  });

  await rpc.videos.importVideo({
    video: { ...data.video, title: "V2" },
    captions: [data.captions[0], { ...data.captions[1], text1: "고맙습니다" }],
    bookmarks: [{ id: crypto.randomUUID(), text: "고맙", captionIdx: 1 }],
  });

  const videos = await rpc.videos.listVideos({});
  expect(videos.items.map((video) => video.title)).toEqual(["V2"]);
  const session = await rpc.videos.getFullSession({
    youtubeId: data.video.youtubeId,
  });
  expect(session!.captions.map((caption) => caption.text1)).toEqual([
    "안녕하세요",
    "고맙습니다",
  ]);
  const bookmarks = await pullBookmarks(rpc, data.video.youtubeId);
  expect(bookmarks.map((b) => [b.text, b.captionIdx])).toEqual([["고맙", 1]]);
});

test("a push with no bookmarks deletes the stored ones", async ({ rpc }) => {
  const data = createVideoData([["안녕하세요", "Hello"]]);
  await rpc.videos.importVideo({
    ...data,
    bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
  });

  await rpc.videos.importVideo({ ...data, bookmarks: [] });

  expect(await pullBookmarks(rpc, data.video.youtubeId)).toEqual([]);
});

test("bookmark ids stay the same across push, pull, and push", async ({
  rpc,
}) => {
  const data = createVideoData([
    ["안녕하세요", "Hello"],
    ["감사합니다", "Thank you"],
  ]);
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  await rpc.videos.importVideo({
    ...data,
    bookmarks: [
      { id: ids[0], text: "안녕", captionIdx: 0 },
      { id: ids[1], text: "감사", captionIdx: 1 },
    ],
  });
  const pulled = await pullBookmarks(rpc, data.video.youtubeId);
  expect(pulled.map((b) => b.id)).toEqual(ids);

  await rpc.videos.importVideo({ ...data, bookmarks: pulled });

  expect(await pullBookmarks(rpc, data.video.youtubeId)).toEqual(pulled);
});

test("a push from a stale sync fails after another device pushes", async ({
  rpc,
}) => {
  const data = createVideoData([["안녕하세요", "Hello"]]);
  const { editedAt: syncedEditedAt } = await rpc.videos.importVideo({
    video: { ...data.video, editedAt: "2026-01-01T00:00:00.000Z" },
    captions: data.captions,
  });

  // Another device that synced the same edit time pushes first
  await rpc.videos.importVideo({
    video: {
      ...data.video,
      editedAt: "2026-01-02T00:00:00.000Z",
      syncedEditedAt,
    },
    captions: data.captions,
    bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
  });

  await expect(
    rpc.videos.importVideo({
      video: {
        ...data.video,
        editedAt: "2026-01-03T00:00:00.000Z",
        syncedEditedAt,
      },
      captions: data.captions,
    }),
  ).rejects.toMatchObject({ code: "CONFLICT" });

  // The other device's push stays
  const session = await rpc.videos.getFullSession({
    youtubeId: data.video.youtubeId,
  });
  expect(session!.video.editedAt).toBe("2026-01-02T00:00:00.000Z");
  expect(session!.bookmarks.map((b) => b.text)).toEqual(["안녕"]);
});

// D1 limits the variables in one statement, so a push this size fails
// unless the server inserts the rows in batches
test("push hundreds of captions and bookmarks in one call", async ({ rpc }) => {
  const count = 350;
  const data = createVideoData(
    Array.from({ length: count }, (_, i) => [`자막${i}`, `caption${i}`]),
  );
  await rpc.videos.importVideo({
    ...data,
    bookmarks: data.captions.map((_, i) => ({
      id: crypto.randomUUID(),
      text: `자막${i}`,
      captionIdx: i,
    })),
  });

  const session = await rpc.videos.getFullSession({
    youtubeId: data.video.youtubeId,
  });
  expect(session!.captions).toHaveLength(count);
  expect(session!.bookmarks).toHaveLength(count);
});

/** The video's bookmarks in the shape a push sends them, in row order */
async function pullBookmarks(rpc: TestRpcClient, youtubeId: string) {
  const session = await rpc.videos.getFullSession({ youtubeId });
  return session!.bookmarks
    .map((bookmark) => ({
      id: bookmark.id,
      text: bookmark.text,
      captionIdx: session!.captions.findIndex(
        (caption) => caption.id === bookmark.captionId,
      ),
    }))
    .sort((a, b) => a.captionIdx - b.captionIdx);
}
