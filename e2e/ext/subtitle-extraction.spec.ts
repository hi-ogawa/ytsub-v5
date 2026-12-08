import { test, expect } from "@playwright/test";
import {
  extractVideoData,
  fetchPlayerApi,
  fetchTrackJson3,
  parseJson3,
  pickBestTrack,
} from "../../src/lib/youtube";

/** Billlie's "cloud palace", a real video with manual ko and en subtitles */
const YOUTUBE_ID = "7GU_VQfgMT0";

test(
  "extractVideoData: metadata + pick tracks",
  { tag: "@youtube" },
  async ({ page }) => {
    await page.goto(`https://www.youtube.com/watch?v=${YOUTUBE_ID}`);

    const result = await page.evaluate(extractVideoData);

    expect(result.video).toEqual({
      youtubeId: YOUTUBE_ID,
      title: "Billlie | 'cloud palace' 𝐁efore sunrise live",
      channelName: "Billlie",
      channelId: "UCyc9sUCxELTDK9vELO5Fzeg",
      duration: 210,
    });

    const track1 = pickBestTrack(result.captionTracks, "ko");
    const track2 = pickBestTrack(result.captionTracks, "en");
    expect(track1).toEqual(
      expect.objectContaining({ languageCode: "ko", kind: undefined }),
    );
    expect(track2).toEqual(
      expect.objectContaining({ languageCode: "en", kind: undefined }),
    );
  },
);

test(
  "fetchPlayerApi: metadata + fetch & parse both tracks",
  { tag: "@youtube" },
  async ({ page }) => {
    await page.goto(`https://www.youtube.com/watch?v=${YOUTUBE_ID}`);

    const result = await page.evaluate(fetchPlayerApi, {
      youtubeId: YOUTUBE_ID,
    });

    expect(result.video).toEqual({
      youtubeId: YOUTUBE_ID,
      title: "Billlie | 'cloud palace' 𝐁efore sunrise live",
      channelName: "Billlie",
      channelId: "UCyc9sUCxELTDK9vELO5Fzeg",
      duration: 210,
    });

    const track1 = pickBestTrack(result.captionTracks, "ko");
    const track2 = pickBestTrack(result.captionTracks, "en");
    expect(track1).toEqual(
      expect.objectContaining({ languageCode: "ko", kind: undefined }),
    );
    expect(track2).toEqual(
      expect.objectContaining({ languageCode: "en", kind: undefined }),
    );

    const [json3Ko, json3En] = await Promise.all([
      page.evaluate(fetchTrackJson3, track1!.baseUrl),
      page.evaluate(fetchTrackJson3, track2!.baseUrl),
    ]);

    const cuesKo = parseJson3(json3Ko);
    const cuesEn = parseJson3(json3En);

    expect(cuesKo.length).toBeGreaterThan(0);
    expect(cuesEn.length).toBeGreaterThan(0);
  },
);
