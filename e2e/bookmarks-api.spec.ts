import { expect } from "@playwright/test";
import { createVideoData, rpcTest as test, setupDb, uid } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ rpc }) => {
  await rpc.auth.register({
    username: `bookmarks-${uid()}`,
    password: "testpassword",
  });
});

test("create, update, and delete bookmarks", async ({ rpc }) => {
  const { videoId } = await rpc.videos.importVideo(
    createVideoData([["안녕 세계", "hello world"]]),
  );

  await rpc.bookmarks.createBookmarks({
    bookmarks: [
      { videoId, text: "안녕", translation: "hello" },
      { videoId, text: "세계", translation: "world", offset: 3 },
    ],
  });
  const created = await rpc.bookmarks.listBookmarks({ videoId });
  // The server makes an id for a bookmark sent without one
  const [hello, world] = created.items.sort((a, b) => a.offset - b.offset);
  expect(hello.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(world.id).not.toBe(hello.id);

  const updated = await rpc.bookmarks.updateBookmark({
    id: hello.id,
    notes: "Common greeting",
  });
  expect(updated.notes).toBe("Common greeting");

  await rpc.bookmarks.deleteBookmark({ id: world.id });
  const after = await rpc.bookmarks.listBookmarks({ videoId });
  expect(after.items).toMatchObject([
    { id: hello.id, notes: "Common greeting" },
  ]);
});

test("update bookmark text and offset within its caption", async ({ rpc }) => {
  const data = createVideoData([["오늘 쌍거풀", "today eyelid"]]);
  const { videoId } = await rpc.videos.importVideo({
    ...data,
    bookmarks: [
      {
        id: crypto.randomUUID(),
        text: "쌍거풀",
        captionIdx: 0,
        offset: 3,
        context: "오늘 쌍거풀",
      },
      {
        id: crypto.randomUUID(),
        text: "eyelid",
        captionIdx: 0,
        side: 1,
        offset: 6,
      },
    ],
  });
  await rpc.videos.updateCaption({
    videoId,
    idx: 0,
    text1: "오늘 쌍꺼풀이",
    text2: "double eyelid today",
  });
  const { items } = await rpc.bookmarks.listBookmarks({ videoId });
  const side0 = items.find((b) => b.side === 0)!;
  const side1 = items.find((b) => b.side === 1)!;

  const updated = await rpc.bookmarks.updateBookmark({
    id: side0.id,
    text: "쌍꺼풀",
    context: "오늘 쌍꺼풀이",
  });
  expect(updated).toMatchObject({
    text: "쌍꺼풀",
    offset: 3,
    context: "오늘 쌍꺼풀이",
  });

  // Side 1 is checked against text2
  await rpc.bookmarks.updateBookmark({ id: side1.id, offset: 7 });

  await expect(
    rpc.bookmarks.updateBookmark({ id: side0.id, offset: 0 }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  const after = await rpc.bookmarks.listBookmarks({ videoId });
  expect(after.items.find((b) => b.id === side0.id)!.offset).toBe(3);
});

test("reject text changes on a bookmark without a caption", async ({ rpc }) => {
  const { videoId } = await rpc.videos.importVideo(
    createVideoData([["단어", "word"]]),
  );
  await rpc.bookmarks.createBookmarks({
    bookmarks: [{ videoId, text: "단어" }],
  });
  const { items } = await rpc.bookmarks.listBookmarks({ videoId });

  await expect(
    rpc.bookmarks.updateBookmark({ id: items[0].id, text: "단어들" }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });

  await rpc.bookmarks.updateBookmark({
    id: items[0].id,
    notes: "still editable",
  });
});
