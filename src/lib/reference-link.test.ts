import { describe, expect, it } from "vitest";
import {
  formatBookmarkReference,
  formatCaptionReference,
  formatSelectionReference,
  formatWebVideoUrl,
  formatYouTubeVideoUrl,
} from "./reference-link.ts";

describe("reference-link", () => {
  it("formats web viewer and YouTube URLs with floored seconds", () => {
    expect(
      formatWebVideoUrl({
        origin: "https://zamak.hiro18181.workers.dev",
        youtubeId: "XW1-morHUiU",
        time: 85.8,
      }),
    ).toBe("https://zamak.hiro18181.workers.dev/videos/XW1-morHUiU?t=85");

    expect(
      formatYouTubeVideoUrl({
        youtubeId: "XW1-morHUiU",
        time: 85.8,
      }),
    ).toBe("https://www.youtube.com/watch?v=XW1-morHUiU&t=85s");
  });

  it("formats caption and bookmark references", () => {
    const url = "https://zamak.hiro18181.workers.dev/videos/-vlRRL-ykrI?t=880";
    expect(formatCaptionReference({ url, text: "[그저 만취 유정]" })).toBe(
      `${url}\n[그저 만취 유정]`,
    );

    expect(
      formatBookmarkReference({
        url,
        text: "그저",
        context: "[그저 만취 유정]",
      }),
    ).toBe(`${url}\nbookmark: 그저\ncaption: [그저 만취 유정]`);

    expect(
      formatBookmarkReference({
        url,
        text: "그저",
        context: "",
      }),
    ).toBe(`${url}\nbookmark: 그저`);

    expect(
      formatSelectionReference({
        url,
        text: "그저",
        context: "[그저 만취 유정]",
      }),
    ).toBe(`${url}\nselected: 그저\ncaption: [그저 만취 유정]`);
  });
});
