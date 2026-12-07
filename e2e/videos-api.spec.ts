import { expect } from "@playwright/test";
import { createVideoData, rpcTest as test, setupDb, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ rpc }) => {
  await rpc.auth.register({
    username: `videos-${uid()}`,
    password: "testpassword",
  });
});

test("a pushed video is listed and pulled with its bookmarks on their rows", async ({
  rpc,
}) => {
  const data = createVideoData([
    ["안녕하세요", "Hello"],
    ["감사합니다", "Thank you"],
  ]);
  await rpc.videos.importVideo({
    ...data,
    bookmarks: [
      {
        id: crypto.randomUUID(),
        text: "감사",
        translation: "thanks",
        captionIdx: 1,
        context: "감사합니다",
      },
    ],
  });

  const videos = await rpc.videos.listVideos({});
  expect(videos.items.map((video) => video.youtubeId)).toEqual([
    data.video.youtubeId,
  ]);

  const session = await rpc.videos.getFullSession({
    youtubeId: data.video.youtubeId,
  });
  expect(session!.captions.map((caption) => caption.text1)).toEqual([
    "안녕하세요",
    "감사합니다",
  ]);
  expect(session!.bookmarks).toMatchObject([
    {
      text: "감사",
      translation: "thanks",
      captionId: session!.captions[1].id,
      timestamp: 1,
    },
  ]);
});

test("delete a video", async ({ rpc }) => {
  const data = createVideoData([["안녕하세요", "Hello"]]);
  const { videoId } = await rpc.videos.importVideo({
    ...data,
    bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
  });

  await rpc.videos.deleteVideo({ id: videoId });

  const videos = await rpc.videos.listVideos({});
  expect(videos.items).toEqual([]);
  expect(
    await rpc.videos.getFullSession({ youtubeId: data.video.youtubeId }),
  ).toBeNull();
});

test("update one caption row", async ({ rpc }) => {
  const data = createVideoData([
    ["안녕하세요", "Hello"],
    ["감사함니다", "Thank you"],
  ]);
  const { videoId } = await rpc.videos.importVideo(data);

  await rpc.videos.updateCaption({ videoId, idx: 1, text1: "감사합니다" });

  const session = await rpc.videos.getFullSession({
    youtubeId: data.video.youtubeId,
  });
  expect(
    session!.captions.map((caption) => [caption.text1, caption.text2]),
  ).toEqual([
    ["안녕하세요", "Hello"],
    ["감사합니다", "Thank you"],
  ]);
  await expect(
    rpc.videos.updateCaption({ videoId, idx: 2, text1: "없음" }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});
