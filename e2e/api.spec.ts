import { expect, test } from "@playwright/test";
import { callApi, setupDb } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.beforeEach(async ({ request }) => {
  await callApi(request, "auth/register", {
    username: `api-${uid()}`,
    password: "testpassword",
  });
});

const uid = () => Math.random().toString(36).slice(2);

const DEFAULT_TRACK_FIELDS = {
  language1: "ko",
  language2: "en",
  vssId1: ".ko",
  vssId2: ".en",
};

test.describe("videos API", () => {
  test("create, list, and get video", async ({ request }) => {
    const youtubeId = `test-${uid()}`;
    const video = await callApi(request, "videos/createVideo", {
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
    const list = await callApi(request, "videos/listVideos", {});
    expect(list.total).toBeGreaterThanOrEqual(1);
    expect(list.items.some((v: any) => v.youtubeId === youtubeId)).toBe(true);

    // Get video (no captions yet)
    const got = await callApi(request, "videos/getVideo", {
      id: video.id,
    });
    expect(got.title).toBe("Test Video");
    expect(got.captionCount).toBe(0);
  });

  test("upsert video on youtube_id conflict", async ({ request }) => {
    const youtubeId = `upsert-${uid()}`;
    await callApi(request, "videos/createVideo", {
      youtubeId,
      title: "Original",
      channelName: "Ch",
      ...DEFAULT_TRACK_FIELDS,
    });
    const video = await callApi(request, "videos/createVideo", {
      youtubeId,
      title: "Updated",
      channelName: "Ch",
      ...DEFAULT_TRACK_FIELDS,
    });
    expect(video.title).toBe("Updated");
  });

  test("delete video cascades captions", async ({ request }) => {
    const youtubeId = `delete-${uid()}`;
    const video = await callApi(request, "videos/createVideo", {
      youtubeId,
      title: "To Delete",
      ...DEFAULT_TRACK_FIELDS,
    });

    await callApi(request, "videos/createCaptions", {
      videoId: video.id,
      captions: [{ idx: 0, begin: 0, end: 1, text1: "테스트", text2: "test" }],
    });

    await callApi(request, "videos/deleteVideo", {
      id: video.id,
    });

    await expect(
      callApi(request, "videos/getVideo", {
        id: video.id,
      }),
    ).rejects.toThrow(new RegExp(`404 .*Video ${video.id} not found`));
  });

  test("create captions for a video", async ({ request }) => {
    const youtubeId = `caption-${uid()}`;
    const video = await callApi(request, "videos/createVideo", {
      youtubeId,
      title: "Caption Video",
      ...DEFAULT_TRACK_FIELDS,
    });

    const result = await callApi(request, "videos/createCaptions", {
      videoId: video.id,
      captions: [
        { idx: 0, begin: 0, end: 2.5, text1: "안녕하세요", text2: "Hello" },
        { idx: 1, begin: 2.5, end: 5, text1: "감사합니다", text2: "Thank you" },
      ],
    });
    expect(result.inserted).toBe(2);

    const got = await callApi(request, "videos/getVideo", {
      id: video.id,
    });
    expect(got.captionCount).toBe(2);
  });

  test("update one caption row", async ({ request }) => {
    const { videoId } = await callApi(request, "videos/importVideo", {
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

    await callApi(request, "videos/updateCaption", {
      videoId,
      idx: 1,
      text1: "감사합니다",
    });

    const captions = await callApi(request, "videos/listCaptions", { videoId });
    expect(captions.map((c: any) => [c.text1, c.text2])).toEqual([
      ["안녕하세요", "Hello"],
      ["감사합니다", "Thank you"],
    ]);

    await expect(
      callApi(request, "videos/updateCaption", {
        videoId,
        idx: 2,
        text1: "없음",
      }),
    ).rejects.toThrow("404");
  });
});

test.describe("importVideo API", () => {
  test("imports video, captions, and bookmarks in one call", async ({
    request,
  }) => {
    const youtubeId = `import-${uid()}`;
    const result = await callApi(request, "videos/importVideo", {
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
    const video = await callApi(request, "videos/getVideo", {
      id: result.videoId,
    });
    expect(video.title).toBe("Import Test");
    expect(video.captionCount).toBe(2);

    // Verify bookmark was created with resolved captionId
    const bookmarks = await callApi(request, "bookmarks/listBookmarks", {
      videoId: result.videoId,
    });
    expect(bookmarks.total).toBe(1);
    expect(bookmarks.items[0].text).toBe("안녕");
    expect(bookmarks.items[0].captionId).toBeGreaterThan(0);
    expect(bookmarks.items[0].timestamp).toBe(0);
  });

  test("imports large caption set (300+) without hitting SQL variable limit", async ({
    request,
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
    const result = await callApi(request, "videos/importVideo", {
      video: { youtubeId, title: "Large Video", ...DEFAULT_TRACK_FIELDS },
      captions,
    });
    expect(result.captions).toBe(captionCount);

    const video = await callApi(request, "videos/getVideo", {
      id: result.videoId,
    });
    expect(video.captionCount).toBe(captionCount);
  });

  test("imports large bookmark set (50+) without hitting SQL variable limit", async ({
    request,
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
    const result = await callApi(request, "videos/importVideo", {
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

    const bookmarkList = await callApi(request, "bookmarks/listBookmarks", {
      videoId: result.videoId,
      limit: 100,
    });
    expect(bookmarkList.total).toBe(bookmarkCount);
  });

  test("re-import replaces captions and bookmarks", async ({ request }) => {
    const youtubeId = `reimport-${uid()}`;
    // First import
    const firstImport = await callApi(request, "videos/importVideo", {
      video: { youtubeId, title: "V1", ...DEFAULT_TRACK_FIELDS },
      captions: [
        { idx: 0, begin: 0, end: 1, text1: "원본", text2: "original" },
      ],
    });

    // Re-import with different data
    const secondImport = await callApi(request, "videos/importVideo", {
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
    const video = await callApi(request, "videos/getVideo", {
      id: secondImport.videoId,
    });
    expect(video.title).toBe("V2");
    expect(video.captionCount).toBe(2);

    const captions = await callApi(request, "videos/listCaptions", {
      videoId: secondImport.videoId,
    });
    expect(captions[0].text1).toBe("갱신");
  });

  test("re-import keeps unchanged caption rows and rewrites changed ones", async ({
    request,
  }) => {
    const youtubeId = `keep-captions-${uid()}`;
    const video = { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS };
    const captions = [
      { idx: 0, begin: 0, end: 1.5, text1: "안녕하세요", text2: "Hello" },
      { idx: 1, begin: 1.5, end: 3, text1: "감사합니다", text2: "Thank you" },
    ];
    const listCaptions = async (videoId: number) =>
      callApi(request, "videos/listCaptions", { videoId });
    const listBookmarks = async (videoId: number) => {
      const { items } = await callApi(request, "bookmarks/listBookmarks", {
        videoId,
      });
      return items
        .map((b: any) => [b.text, b.captionId, b.timestamp])
        .sort((a: any, b: any) => a[0].localeCompare(b[0]));
    };

    const { videoId } = await callApi(request, "videos/importVideo", {
      video,
      captions,
      bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
    });
    const before = await listCaptions(videoId);

    // Bookmarks-only push
    const bookmarksOnly = await callApi(request, "videos/importVideo", {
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
    expect(kept.map((c: any) => c.id)).toEqual(before.map((c: any) => c.id));
    expect(await listBookmarks(videoId)).toEqual([
      ["감사", kept[1].id, 1.5],
      ["안녕", kept[0].id, 0],
    ]);

    // Changed captions
    await callApi(request, "videos/importVideo", {
      video,
      captions: [captions[0], { ...captions[1], text1: "고맙습니다" }],
      bookmarks: [
        { id: crypto.randomUUID(), text: "안녕", captionIdx: 0 },
        { id: crypto.randomUUID(), text: "고맙", captionIdx: 1 },
      ],
    });
    const rewritten = await listCaptions(videoId);
    expect(rewritten.map((c: any) => c.text1)).toEqual([
      "안녕하세요",
      "고맙습니다",
    ]);
    for (const caption of rewritten) {
      expect(before.map((c: any) => c.id)).not.toContain(caption.id);
    }
    expect(await listBookmarks(videoId)).toEqual([
      ["고맙", rewritten[1].id, 1.5],
      ["안녕", rewritten[0].id, 0],
    ]);
  });

  test("bookmark ids stay the same across push, pull, and push", async ({
    request,
  }) => {
    const youtubeId = `bookmark-ids-${uid()}`;
    const video = { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS };
    const captions = [
      { idx: 0, begin: 0, end: 1.5, text1: "안녕하세요", text2: "Hello" },
      { idx: 1, begin: 1.5, end: 3, text1: "감사합니다", text2: "Thank you" },
    ];
    const ids = [crypto.randomUUID(), crypto.randomUUID()];
    const pull = async () => {
      const session = await callApi(request, "videos/getFullSession", {
        youtubeId,
      });
      return session.bookmarks
        .map((b: any) => ({
          id: b.id,
          text: b.text,
          captionIdx: session.captions.findIndex(
            (c: any) => c.id === b.captionId,
          ),
        }))
        .sort((a: any, b: any) => (a.id < b.id ? -1 : 1));
    };

    await callApi(request, "videos/importVideo", {
      video,
      captions,
      bookmarks: [
        { id: ids[0], text: "안녕", captionIdx: 0 },
        { id: ids[1], text: "감사", captionIdx: 1 },
      ],
    });
    const pulled = await pull();
    expect(pulled.map((b: any) => b.id)).toEqual([...ids].sort());

    await callApi(request, "videos/importVideo", {
      video,
      captions,
      bookmarks: pulled,
    });
    expect(await pull()).toEqual(pulled);
  });

  test("rejects bookmarks without ids", async ({ request }) => {
    const video = {
      youtubeId: `bookmark-no-id-${uid()}`,
      title: "V",
      ...DEFAULT_TRACK_FIELDS,
    };
    const captions = [
      { idx: 0, begin: 0, end: 1, text1: "안녕하세요", text2: "Hello" },
    ];
    const id = crypto.randomUUID();
    const { videoId } = await callApi(request, "videos/importVideo", {
      video,
      captions,
      bookmarks: [{ id, text: "안녕", captionIdx: 0 }],
    });

    await expect(
      callApi(request, "videos/importVideo", {
        video,
        captions,
        bookmarks: [{ text: "안녕", captionIdx: 0 }],
      }),
    ).rejects.toThrow("400");
    const { items } = await callApi(request, "bookmarks/listBookmarks", {
      videoId,
    });
    expect(items.map((b: any) => b.id)).toEqual([id]);
  });

  test("re-import with no bookmarks deletes stored bookmarks", async ({
    request,
  }) => {
    const youtubeId = `reimport-empty-${uid()}`;
    const video = { youtubeId, title: "V", ...DEFAULT_TRACK_FIELDS };
    const captions = [
      { idx: 0, begin: 0, end: 1, text1: "안녕하세요", text2: "Hello" },
    ];
    const { videoId } = await callApi(request, "videos/importVideo", {
      video,
      captions,
      bookmarks: [{ id: crypto.randomUUID(), text: "안녕", captionIdx: 0 }],
    });

    await callApi(request, "videos/importVideo", {
      video,
      captions,
      bookmarks: [],
    });

    const bookmarks = await callApi(request, "bookmarks/listBookmarks", {
      videoId,
    });
    expect(bookmarks.total).toBe(0);
  });
});

test.describe("bookmarks API", () => {
  test("create, list, and update bookmarks", async ({ request }) => {
    const youtubeId = `bookmark-${uid()}`;
    const video = await callApi(request, "videos/createVideo", {
      youtubeId,
      title: "Bookmark Video",
      ...DEFAULT_TRACK_FIELDS,
    });

    const created = await callApi(request, "bookmarks/createBookmarks", {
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

    const list = await callApi(request, "bookmarks/listBookmarks", {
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
    const updated = await callApi(request, "bookmarks/updateBookmark", {
      id: bookmarkId,
      notes: "Common greeting",
    });
    expect(updated.notes).toBe("Common greeting");
  });

  test("delete bookmark", async ({ request }) => {
    const youtubeId = `del-bm-${uid()}`;
    const video = await callApi(request, "videos/createVideo", {
      youtubeId,
      title: "BM Del",
      ...DEFAULT_TRACK_FIELDS,
    });
    await callApi(request, "bookmarks/createBookmarks", {
      bookmarks: [{ videoId: video.id, text: "삭제", timestamp: 0 }],
    });
    const list = await callApi(request, "bookmarks/listBookmarks", {
      videoId: video.id,
    });
    await callApi(request, "bookmarks/deleteBookmark", {
      id: list.items[0].id,
    });

    const after = await callApi(request, "bookmarks/listBookmarks", {
      videoId: video.id,
    });
    expect(after.total).toBe(0);
  });

  test("update bookmark text and offset within its caption", async ({
    request,
  }) => {
    const { videoId } = await callApi(request, "videos/importVideo", {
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
    await callApi(request, "videos/updateCaption", {
      videoId,
      idx: 0,
      text1: "오늘 쌍꺼풀이",
      text2: "double eyelid today",
    });
    const { items } = await callApi(request, "bookmarks/listBookmarks", {
      videoId,
    });
    const side0 = items.find((b: any) => b.side === 0);
    const side1 = items.find((b: any) => b.side === 1);

    const updated = await callApi(request, "bookmarks/updateBookmark", {
      id: side0.id,
      text: "쌍꺼풀",
      context: "오늘 쌍꺼풀이",
    });
    expect(updated.text).toBe("쌍꺼풀");
    expect(updated.offset).toBe(3);
    expect(updated.context).toBe("오늘 쌍꺼풀이");

    // Side 1 is checked against text2
    await callApi(request, "bookmarks/updateBookmark", {
      id: side1.id,
      offset: 7,
    });

    await expect(
      callApi(request, "bookmarks/updateBookmark", {
        id: side0.id,
        offset: 0,
      }),
    ).rejects.toThrow("400");
    const after = await callApi(request, "bookmarks/listBookmarks", {
      videoId,
    });
    expect(after.items.find((b: any) => b.id === side0.id).offset).toBe(3);
  });

  test("reject text changes on a bookmark without a caption", async ({
    request,
  }) => {
    const video = await callApi(request, "videos/createVideo", {
      youtubeId: `bm-nocap-${uid()}`,
      title: "V",
      ...DEFAULT_TRACK_FIELDS,
    });
    await callApi(request, "bookmarks/createBookmarks", {
      bookmarks: [{ videoId: video.id, text: "단어" }],
    });
    const { items } = await callApi(request, "bookmarks/listBookmarks", {
      videoId: video.id,
    });

    await expect(
      callApi(request, "bookmarks/updateBookmark", {
        id: items[0].id,
        text: "단어들",
      }),
    ).rejects.toThrow("400");

    await callApi(request, "bookmarks/updateBookmark", {
      id: items[0].id,
      notes: "still editable",
    });
  });
});
