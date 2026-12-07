import { expect } from "@playwright/test";
import {
  rpcTest as test,
  DEFAULT_TRACK_FIELDS,
  setupDb,
  uid,
} from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ rpc }) => {
  await rpc.auth.register({
    username: `api-${uid()}`,
    password: "testpassword",
  });
});

test.describe("videos API", () => {
  test("create, list, and get video", async ({ rpc }) => {
    const youtubeId = `test-${uid()}`;
    const video = await rpc.videos.createVideo({
      youtubeId,
      title: "Test Video",
      channelName: "Test Channel",
      duration: 300,
      ...DEFAULT_TRACK_FIELDS,
    });
    expect(video.youtubeId).toBe(youtubeId);
    expect(video.title).toBe("Test Video");
    expect(video.id).toBeGreaterThan(0);

    // List videos
    const list = await rpc.videos.listVideos({});
    expect(list.total).toBeGreaterThanOrEqual(1);
    expect(list.items.some((v) => v.youtubeId === youtubeId)).toBe(true);

    // Get video (no captions yet)
    const got = await rpc.videos.getVideo({
      id: video.id,
    });
    expect(got.title).toBe("Test Video");
    expect(got.captionCount).toBe(0);
  });

  test("upsert video on youtube_id conflict", async ({ rpc }) => {
    const youtubeId = `upsert-${uid()}`;
    await rpc.videos.createVideo({
      youtubeId,
      title: "Original",
      channelName: "Ch",
      ...DEFAULT_TRACK_FIELDS,
    });
    const video = await rpc.videos.createVideo({
      youtubeId,
      title: "Updated",
      channelName: "Ch",
      ...DEFAULT_TRACK_FIELDS,
    });
    expect(video.title).toBe("Updated");
  });

  test("delete video cascades captions", async ({ rpc }) => {
    const youtubeId = `delete-${uid()}`;
    const video = await rpc.videos.createVideo({
      youtubeId,
      title: "To Delete",
      ...DEFAULT_TRACK_FIELDS,
    });

    await rpc.videos.createCaptions({
      videoId: video.id,
      captions: [{ idx: 0, begin: 0, end: 1, text1: "테스트", text2: "test" }],
    });

    await rpc.videos.deleteVideo({
      id: video.id,
    });

    await expect(
      rpc.videos.getVideo({
        id: video.id,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: `Video ${video.id} not found`,
    });
  });

  test("create captions for a video", async ({ rpc }) => {
    const youtubeId = `caption-${uid()}`;
    const video = await rpc.videos.createVideo({
      youtubeId,
      title: "Caption Video",
      ...DEFAULT_TRACK_FIELDS,
    });

    const result = await rpc.videos.createCaptions({
      videoId: video.id,
      captions: [
        { idx: 0, begin: 0, end: 2.5, text1: "안녕하세요", text2: "Hello" },
        { idx: 1, begin: 2.5, end: 5, text1: "감사합니다", text2: "Thank you" },
      ],
    });
    expect(result.inserted).toBe(2);

    const got = await rpc.videos.getVideo({
      id: video.id,
    });
    expect(got.captionCount).toBe(2);
  });

  test("update one caption row", async ({ rpc }) => {
    const { videoId } = await rpc.videos.importVideo({
      video: {
        youtubeId: `update-cap-${uid()}`,
        title: "V",
        ...DEFAULT_TRACK_FIELDS,
      },
      captions: [
        { idx: 0, begin: 0, end: 1, text1: "안녕하세요", text2: "Hello" },
        { idx: 1, begin: 1, end: 2, text1: "감사함니다", text2: "Thank you" },
      ],
    });

    await rpc.videos.updateCaption({
      videoId,
      idx: 1,
      text1: "감사합니다",
    });

    const captions = await rpc.videos.listCaptions({ videoId });
    expect(captions.map((c) => [c.text1, c.text2])).toEqual([
      ["안녕하세요", "Hello"],
      ["감사합니다", "Thank you"],
    ]);

    await expect(
      rpc.videos.updateCaption({
        videoId,
        idx: 2,
        text1: "없음",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

test.describe("archive API", () => {
  test("archiving leaves a video out of lists until unarchived", async ({
    rpc,
  }) => {
    const youtubeId = `archive-${uid()}`;
    const input = {
      video: { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS },
      captions: [{ idx: 0, begin: 0, end: 1, text1: "가", text2: "a" }],
    };
    const { editedAt } = await rpc.videos.importVideo(input);

    const { archivedAt } = await rpc.videos.setArchived({
      youtubeId,
      archived: true,
    });
    expect(archivedAt).toEqual(expect.any(String));
    const listed = await rpc.videos.listVideos({});
    expect(listed.items.map((v) => v.youtubeId)).not.toContain(youtubeId);
    expect(listed.total).toBe(0);
    const all = await rpc.videos.listVideos({ includeArchived: true });
    // Archiving isn't a content edit
    expect(all.items).toMatchObject([{ youtubeId, archivedAt, editedAt }]);

    // A push replaces the content and keeps the flag
    await rpc.videos.importVideo(input);
    const afterPush = await rpc.videos.listVideos({ includeArchived: true });
    expect(afterPush.items).toMatchObject([{ youtubeId, archivedAt }]);

    await rpc.videos.setArchived({ youtubeId, archived: false });
    const restored = await rpc.videos.listVideos({});
    expect(restored.items).toMatchObject([{ youtubeId, archivedAt: null }]);
  });

  test("rejects a video that isn't on the server", async ({ rpc }) => {
    await expect(
      rpc.videos.setArchived({ youtubeId: `none-${uid()}`, archived: true }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

test.describe("importVideo API", () => {
  test("imports video, captions, and bookmarks in one call", async ({
    rpc,
  }) => {
    const youtubeId = `import-${uid()}`;
    const result = await rpc.videos.importVideo({
      video: {
        youtubeId,
        title: "Import Test",
        channelName: "Test Channel",
        duration: 100,
        ...DEFAULT_TRACK_FIELDS,
      },
      captions: [
        { idx: 0, begin: 0, end: 3, text1: "안녕하세요", text2: "Hello" },
        { idx: 1, begin: 3, end: 6, text1: "감사합니다", text2: "Thank you" },
      ],
      bookmarks: [
        {
          id: crypto.randomUUID(),
          text: "안녕",
          translation: "hello",
          captionIdx: 0,
          side: 0,
          offset: 0,
          context: "안녕하세요",
        },
      ],
    });
    expect(result.videoId).toBeGreaterThan(0);
    expect(result.captions).toBe(2);
    expect(result.bookmarks).toBe(1);

    // Verify video exists with captions
    const video = await rpc.videos.getVideo({
      id: result.videoId,
    });
    expect(video.title).toBe("Import Test");
    expect(video.captionCount).toBe(2);

    // Verify bookmark was created with resolved captionId
    const bookmarks = await rpc.bookmarks.listBookmarks({
      videoId: result.videoId,
    });
    expect(bookmarks.total).toBe(1);
    expect(bookmarks.items[0].text).toBe("안녕");
    expect(bookmarks.items[0].captionId).toBeGreaterThan(0);
    expect(bookmarks.items[0].timestamp).toBe(0);
  });

  test("imports large caption set (300+) without hitting SQL variable limit", async ({
    rpc,
  }) => {
    const youtubeId = `large-${uid()}`;
    const captionCount = 350;
    const captions = Array.from({ length: captionCount }, (_, i) => ({
      idx: i,
      begin: i * 2,
      end: i * 2 + 2,
      text1: `자막${i}`,
      text2: `caption${i}`,
    }));
    const result = await rpc.videos.importVideo({
      video: { youtubeId, title: "Large Video", ...DEFAULT_TRACK_FIELDS },
      captions,
    });
    expect(result.captions).toBe(captionCount);

    const video = await rpc.videos.getVideo({
      id: result.videoId,
    });
    expect(video.captionCount).toBe(captionCount);
  });

  test("imports large bookmark set (50+) without hitting SQL variable limit", async ({
    rpc,
  }) => {
    const youtubeId = `large-bm-${uid()}`;
    const bookmarkCount = 50;
    const captions = Array.from({ length: bookmarkCount }, (_, i) => ({
      idx: i,
      begin: i * 2,
      end: i * 2 + 2,
      text1: `자막${i}`,
      text2: `caption${i}`,
    }));
    const bookmarks = Array.from({ length: bookmarkCount }, (_, i) => ({
      id: crypto.randomUUID(),
      text: `단어${i}`,
      translation: `word${i}`,
      captionIdx: i,
      side: 0,
      offset: 0,
      context: `자막${i}`,
    }));
    const result = await rpc.videos.importVideo({
      video: {
        youtubeId,
        title: "Large Bookmark Video",
        ...DEFAULT_TRACK_FIELDS,
      },
      captions,
      bookmarks,
    });
    expect(result.captions).toBe(bookmarkCount);
    expect(result.bookmarks).toBe(bookmarkCount);

    const bookmarkList = await rpc.bookmarks.listBookmarks({
      videoId: result.videoId,
      limit: 100,
    });
    expect(bookmarkList.total).toBe(bookmarkCount);
  });

  test("re-import replaces captions and bookmarks", async ({ rpc }) => {
    const youtubeId = `reimport-${uid()}`;
    // First import
    const firstImport = await rpc.videos.importVideo({
      video: { youtubeId, title: "V1", ...DEFAULT_TRACK_FIELDS },
      captions: [
        { idx: 0, begin: 0, end: 1, text1: "원본", text2: "original" },
      ],
    });

    // Re-import with different data
    const secondImport = await rpc.videos.importVideo({
      video: { youtubeId, title: "V2", ...DEFAULT_TRACK_FIELDS },
      captions: [
        { idx: 0, begin: 0, end: 2, text1: "갱신", text2: "updated" },
        { idx: 1, begin: 2, end: 4, text1: "추가", text2: "added" },
      ],
    });

    // Same video ID (upsert)
    expect(secondImport.videoId).toBe(firstImport.videoId);
    expect(secondImport.captions).toBe(2);

    // Captions replaced, not accumulated
    const video = await rpc.videos.getVideo({
      id: secondImport.videoId,
    });
    expect(video.title).toBe("V2");
    expect(video.captionCount).toBe(2);

    const captions = await rpc.videos.listCaptions({
      videoId: secondImport.videoId,
    });
    expect(captions[0].text1).toBe("갱신");
  });

  test("re-import keeps unchanged caption rows and rewrites changed ones", async ({
    rpc,
  }) => {
    const youtubeId = `keep-captions-${uid()}`;
    const video = { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS };
    const captions = [
      { idx: 0, begin: 0, end: 1.5, text1: "안녕하세요", text2: "Hello" },
      { idx: 1, begin: 1.5, end: 3, text1: "감사합니다", text2: "Thank you" },
    ];
    const listCaptions = async (videoId: number) =>
      rpc.videos.listCaptions({ videoId });
    const listBookmarks = async (videoId: number) => {
      const { items } = await rpc.bookmarks.listBookmarks({
        videoId,
      });
      return items
        .map((b) => [b.text, b.captionId, b.timestamp] as const)
        .sort((a, b) => a[0].localeCompare(b[0]));
    };

    const { videoId } = await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
    });
    const before = await listCaptions(videoId);

    // Bookmarks-only push
    const bookmarksOnly = await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: [
        { id: crypto.randomUUID(), text: "안녕", captionIdx: 0 },
        { id: crypto.randomUUID(), text: "감사", captionIdx: 1 },
      ],
    });
    expect(bookmarksOnly.captions).toBe(2);
    expect(bookmarksOnly.bookmarks).toBe(2);
    const kept = await listCaptions(videoId);
    expect(kept.map((c) => c.id)).toEqual(before.map((c) => c.id));
    expect(await listBookmarks(videoId)).toEqual([
      ["감사", kept[1].id, 1.5],
      ["안녕", kept[0].id, 0],
    ]);

    // Changed captions
    await rpc.videos.importVideo({
      video,
      captions: [captions[0], { ...captions[1], text1: "고맙습니다" }],
      bookmarks: [
        { id: crypto.randomUUID(), text: "안녕", captionIdx: 0 },
        { id: crypto.randomUUID(), text: "고맙", captionIdx: 1 },
      ],
    });
    const rewritten = await listCaptions(videoId);
    expect(rewritten.map((c) => c.text1)).toEqual(["안녕하세요", "고맙습니다"]);
    for (const caption of rewritten) {
      expect(before.map((c) => c.id)).not.toContain(caption.id);
    }
    expect(await listBookmarks(videoId)).toEqual([
      ["고맙", rewritten[1].id, 1.5],
      ["안녕", rewritten[0].id, 0],
    ]);
  });

  test("bookmark ids stay the same across push, pull, and push", async ({
    rpc,
  }) => {
    const youtubeId = `bookmark-ids-${uid()}`;
    const video = { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS };
    const captions = [
      { idx: 0, begin: 0, end: 1.5, text1: "안녕하세요", text2: "Hello" },
      { idx: 1, begin: 1.5, end: 3, text1: "감사합니다", text2: "Thank you" },
    ];
    const ids = [crypto.randomUUID(), crypto.randomUUID()];
    const pull = async () => {
      const session = await rpc.videos.getFullSession({
        youtubeId,
      });
      return session!.bookmarks
        .map((b) => ({
          id: b.id,
          text: b.text,
          captionIdx: session!.captions.findIndex((c) => c.id === b.captionId),
        }))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
    };

    await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: [
        { id: ids[0], text: "안녕", captionIdx: 0 },
        { id: ids[1], text: "감사", captionIdx: 1 },
      ],
    });
    const pulled = await pull();
    expect(pulled.map((b) => b.id)).toEqual([...ids].sort());

    await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: pulled,
    });
    expect(await pull()).toEqual(pulled);
  });

  test("rejects bookmarks without ids", async ({ rpc }) => {
    const video = {
      youtubeId: `bookmark-no-id-${uid()}`,
      title: "V",
      ...DEFAULT_TRACK_FIELDS,
    };
    const captions = [
      { idx: 0, begin: 0, end: 1, text1: "안녕하세요", text2: "Hello" },
    ];
    const id = crypto.randomUUID();
    const { videoId } = await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: [{ id, text: "안녕", captionIdx: 0 }],
    });

    await expect(
      rpc.videos.importVideo({
        video,
        captions,
        // @ts-expect-error The server rejects a bookmark without an id
        bookmarks: [{ text: "안녕", captionIdx: 0 }],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const { items } = await rpc.bookmarks.listBookmarks({
      videoId,
    });
    expect(items.map((b) => b.id)).toEqual([id]);
  });

  test("re-import with no bookmarks deletes stored bookmarks", async ({
    rpc,
  }) => {
    const youtubeId = `reimport-empty-${uid()}`;
    const video = { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS };
    const captions = [
      { idx: 0, begin: 0, end: 1, text1: "안녕하세요", text2: "Hello" },
    ];
    const { videoId } = await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
    });

    await rpc.videos.importVideo({
      video,
      captions,
      bookmarks: [],
    });

    const bookmarks = await rpc.bookmarks.listBookmarks({
      videoId,
    });
    expect(bookmarks.total).toBe(0);
  });
});

test.describe("bookmarks API", () => {
  test("create, list, and update bookmarks", async ({ rpc }) => {
    const youtubeId = `bookmark-${uid()}`;
    const video = await rpc.videos.createVideo({
      youtubeId,
      title: "Bookmark Video",
      ...DEFAULT_TRACK_FIELDS,
    });

    const created = await rpc.bookmarks.createBookmarks({
      bookmarks: [
        {
          videoId: video.id,
          text: "안녕",
          translation: "hello",
          timestamp: 1.5,
        },
        {
          videoId: video.id,
          text: "세계",
          translation: "world",
          timestamp: 3.0,
        },
      ],
    });
    expect(created.inserted).toBe(2);

    const list = await rpc.bookmarks.listBookmarks({
      videoId: video.id,
    });
    expect(list.total).toBe(2);
    // The server generates a UUID for a bookmark sent without an id
    for (const bookmark of list.items) {
      expect(bookmark.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
    }
    const bookmarkId = list.items[0].id;
    const updated = await rpc.bookmarks.updateBookmark({
      id: bookmarkId,
      notes: "Common greeting",
    });
    expect(updated.notes).toBe("Common greeting");
  });

  test("delete bookmark", async ({ rpc }) => {
    const youtubeId = `del-bm-${uid()}`;
    const video = await rpc.videos.createVideo({
      youtubeId,
      title: "BM Del",
      ...DEFAULT_TRACK_FIELDS,
    });
    await rpc.bookmarks.createBookmarks({
      bookmarks: [{ videoId: video.id, text: "삭제", timestamp: 0 }],
    });
    const list = await rpc.bookmarks.listBookmarks({
      videoId: video.id,
    });
    await rpc.bookmarks.deleteBookmark({
      id: list.items[0].id,
    });

    const after = await rpc.bookmarks.listBookmarks({
      videoId: video.id,
    });
    expect(after.total).toBe(0);
  });

  test("update bookmark text and offset within its caption", async ({
    rpc,
  }) => {
    const { videoId } = await rpc.videos.importVideo({
      video: {
        youtubeId: `bm-text-${uid()}`,
        title: "V",
        ...DEFAULT_TRACK_FIELDS,
      },
      captions: [
        {
          idx: 0,
          begin: 0,
          end: 1,
          text1: "오늘 쌍거풀",
          text2: "today eyelid",
        },
      ],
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
    const { items } = await rpc.bookmarks.listBookmarks({
      videoId,
    });
    const side0 = items.find((b) => b.side === 0)!;
    const side1 = items.find((b) => b.side === 1)!;

    const updated = await rpc.bookmarks.updateBookmark({
      id: side0.id,
      text: "쌍꺼풀",
      context: "오늘 쌍꺼풀이",
    });
    expect(updated.text).toBe("쌍꺼풀");
    expect(updated.offset).toBe(3);
    expect(updated.context).toBe("오늘 쌍꺼풀이");

    // Side 1 is checked against text2
    await rpc.bookmarks.updateBookmark({
      id: side1.id,
      offset: 7,
    });

    await expect(
      rpc.bookmarks.updateBookmark({
        id: side0.id,
        offset: 0,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const after = await rpc.bookmarks.listBookmarks({
      videoId,
    });
    expect(after.items.find((b) => b.id === side0.id)!.offset).toBe(3);
  });

  test("reject text changes on a bookmark without a caption", async ({
    rpc,
  }) => {
    const video = await rpc.videos.createVideo({
      youtubeId: `bm-nocap-${uid()}`,
      title: "V",
      ...DEFAULT_TRACK_FIELDS,
    });
    await rpc.bookmarks.createBookmarks({
      bookmarks: [{ videoId: video.id, text: "단어" }],
    });
    const { items } = await rpc.bookmarks.listBookmarks({
      videoId: video.id,
    });

    await expect(
      rpc.bookmarks.updateBookmark({
        id: items[0].id,
        text: "단어들",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await rpc.bookmarks.updateBookmark({
      id: items[0].id,
      notes: "still editable",
    });
  });
});
