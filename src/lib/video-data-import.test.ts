import { expect, test } from "vitest";
import type { CaptionSession } from "./caption-panel-runtime.ts";
import type { ExtensionBookmark } from "./extension-bookmarks.ts";
import { applyVideoData } from "./video-data-import.ts";

const BOOKMARK: ExtensionBookmark = {
  id: "b1",
  text: "쌍거풀",
  side: 0,
  offset: 0,
  captionIndex: 0,
  timestamp: 1,
  context: "쌍거풀이 생겼다",
  translation: "double eyelid",
  notes: "kept",
  createdAt: "2026-01-01T00:00:00Z",
};

const SESSION: CaptionSession = {
  video: {
    youtubeId: "abc",
    title: "Title",
    channelName: "",
    channelId: "",
    duration: 0,
  },
  vssId1: "a.ko",
  vssId2: ".en",
  rows: [
    {
      idx: 0,
      begin: 1,
      end: 2,
      text1: "쌍거풀이 생겼다",
      text2: "Got double eyelids",
      cue1Indices: [],
      cue2Indices: [],
      text1Segments: ["쌍거풀이 생겼다"],
      text2Segments: ["Got double eyelids"],
    },
  ],
  bookmarks: [BOOKMARK],
};

const CAPTIONS = [
  { idx: 0, begin: 1, end: 2, text1: "안녕하세요", text2: "Hello" },
  {
    idx: 1,
    begin: 2,
    end: 4,
    text1: "갑자기 쌍꺼풀이 생겼다",
    text2: "Double eyelids",
  },
];

function apply(json: unknown) {
  return applyVideoData({ raw: JSON.stringify(json), session: SESSION });
}

test("fills an existing bookmark and keeps fields it doesn't give", () => {
  const { update, summary } = apply({
    bookmarks: [{ id: "b1", translation: "double eyelids", etymology: "" }],
  });
  expect(update.rows).toBeUndefined();
  expect(update.bookmarks).toEqual([
    { ...BOOKMARK, translation: "double eyelids", etymology: "" },
  ]);
  expect(summary).toBe("Imported: updated 1 bookmarks");
});

test("adds a new bookmark at the first match in its row", () => {
  const { update, summary } = apply({
    bookmarks: [
      { id: "b1" },
      { captionIdx: 0, text: "생겼다", translation: "appeared" },
    ],
  });
  expect(update.bookmarks?.[1]).toMatchObject({
    text: "생겼다",
    side: 0,
    offset: 5,
    captionIndex: 0,
    context: "쌍거풀이 생겼다",
    timestamp: 1,
    translation: "appeared",
  });
  expect(summary).toBe("Imported: added 1 bookmarks");
});

test("updates instead of duplicating a new bookmark at an existing one's place", () => {
  const { update, summary } = apply({
    bookmarks: [
      { id: "b1" },
      { captionIdx: 0, text: "쌍거풀", translation: "revised" },
    ],
  });
  expect(update.bookmarks).toEqual([{ ...BOOKMARK, translation: "revised" }]);
  expect(summary).toBe("Imported: updated 1 bookmarks");
});

test("skips a new bookmark whose text isn't in its row", () => {
  const { update, summary } = apply({
    bookmarks: [{ id: "b1" }, { captionIdx: 0, text: "없다" }],
  });
  expect(update.bookmarks).toEqual([BOOKMARK]);
  expect(summary).toContain("1 skipped");
});

test("rejects an unknown bookmark id", () => {
  expect(() => apply({ bookmarks: [{ id: "nope", notes: "" }] })).toThrow(
    "Unknown bookmark id nope",
  );
});

test("replaces the rows and moves a bookmark to its new row", () => {
  const { update } = apply({
    captions: CAPTIONS,
    bookmarks: [{ id: "b1", captionIdx: 1, offset: 4, text: "쌍꺼풀" }],
  });
  expect(update).not.toHaveProperty("vssId1");
  expect(update.rows?.map((r) => r.text1)).toEqual([
    "안녕하세요",
    "갑자기 쌍꺼풀이 생겼다",
  ]);
  expect(update.bookmarks).toEqual([
    {
      ...BOOKMARK,
      text: "쌍꺼풀",
      offset: 4,
      captionIndex: 1,
      context: "갑자기 쌍꺼풀이 생겼다",
      timestamp: 2,
    },
  ]);
});

test("keeps an unlisted bookmark that a new entry repeats", () => {
  const { update, summary } = apply({
    bookmarks: [{ captionIdx: 0, text: "쌍거풀" }],
  });
  expect(update.bookmarks).toEqual([BOOKMARK]);
  expect(summary).toBe("Imported: updated 1 bookmarks");
});

test("removes a bookmark the list leaves out", () => {
  const { update, summary } = apply({ bookmarks: [] });
  expect(update.bookmarks).toEqual([]);
  expect(summary).toBe("Imported: removed 1 bookmarks");
});

test("keeps the bookmarks when the change has no list", () => {
  const { update, summary } = apply({});
  expect(update.bookmarks).toBeUndefined();
  expect(summary).toBe("Nothing changed");
});

test("rejects new rows without the bookmarks to place on them", () => {
  expect(() => apply({ captions: CAPTIONS })).toThrow(
    '"captions" needs "bookmarks", to place each bookmark on the new rows',
  );
});

test("rejects a moved bookmark whose text isn't at its offset", () => {
  expect(() =>
    apply({
      captions: CAPTIONS,
      bookmarks: [{ id: "b1", captionIdx: 1, offset: 0, text: "쌍꺼풀" }],
    }),
  ).toThrow('"쌍꺼풀" not at offset 0 in caption 1');
});

test("checks an English-side bookmark against text2", () => {
  const { update } = apply({
    captions: CAPTIONS,
    bookmarks: [
      { id: "b1", captionIdx: 1, offset: 7, text: "eyelids", side: 1 },
    ],
  });
  expect(update.bookmarks?.[0]).toMatchObject({
    side: 1,
    context: "Double eyelids",
  });
});

test("takes new caption tracks with new rows", () => {
  const { update } = apply({
    video: { vssId1: ".ko", vssId2: "a.en" },
    captions: CAPTIONS,
    bookmarks: [{ id: "b1", captionIdx: 1, offset: 4, text: "쌍꺼풀" }],
  });
  expect(update).toMatchObject({ vssId1: ".ko", vssId2: "a.en" });
  expect(update.rows).toHaveLength(2);
});

test("rejects caption tracks without new rows", () => {
  expect(() => apply({ video: { vssId1: ".ko", vssId2: ".en" } })).toThrow(
    '"video" changes the caption tracks, so it needs "captions"',
  );
});

test("reads an exported video as a change that names everything", () => {
  const { update, summary } = apply({
    video: {
      youtubeId: "abc",
      title: "Title",
      vssId1: ".ko",
      vssId2: ".en",
    },
    captions: CAPTIONS,
    bookmarks: [
      {
        id: "b1",
        captionIdx: 1,
        offset: 4,
        text: "쌍꺼풀",
        context: "갑자기 쌍꺼풀이 생겼다",
        translation: "double eyelid",
        notes: "kept",
      },
    ],
  });
  expect(update).toMatchObject({ vssId1: ".ko", vssId2: ".en" });
  expect(update.bookmarks).toMatchObject([
    { id: "b1", captionIndex: 1, offset: 4, notes: "kept" },
  ]);
  expect(summary).toBe(
    "Imported: replaced the captions with 2 rows, updated 1 bookmarks",
  );
});

test("rejects data for another video", () => {
  expect(() =>
    apply({
      video: { youtubeId: "xyz", vssId1: ".ko", vssId2: ".en" },
      captions: [],
    }),
  ).toThrow("The data is for video xyz, not abc");
});

test("reads JSON inside a fenced code block", () => {
  const { summary } = applyVideoData({
    raw: '```json\n{"bookmarks": [{"id": "b1", "notes": "x"}]}\n```',
    session: SESSION,
  });
  expect(summary).toBe("Imported: updated 1 bookmarks");
});
