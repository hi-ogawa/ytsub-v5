import type { Page } from "@playwright/test";
import type {
  YouTubeCueOptions,
  YouTubeEmbedPlayer,
  YouTubeIframeApi,
  YouTubePlayerOptions,
} from "../src/components/youtube-player.tsx";

/**
 * Replace the web app's embedded YouTube player with one that only records
 * calls, and keep the page off youtube.com. The video never plays, and the app
 * gets no player until the test calls `makeReady`, as while the embed loads.
 */
export async function mockYouTubePlayer(page: Page) {
  await page.route("https://www.youtube.com/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/iframe_api") {
      await route.fulfill({
        contentType: "text/javascript",
        body: `(${installIframeApi})()`,
      });
    } else {
      await route.abort();
    }
  });

  return {
    makeReady: () => page.evaluate(() => window.__e2e_youtubePlayer.ready!()),
    getPlayCount: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.playCount),
    getLastCue: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.cues.at(-1)),
  };
}

interface YouTubePlayerRecord {
  playCount: number;
  cues: YouTubeCueOptions[];
  /** Set once the app creates the player */
  ready?: () => void;
}

declare global {
  interface Window {
    __e2e_youtubePlayer: YouTubePlayerRecord;
  }
}

/** Runs in the page from its source text, so it can't use anything outside it */
function installIframeApi() {
  const record: YouTubePlayerRecord = { playCount: 0, cues: [] };
  window.__e2e_youtubePlayer = record;
  const youtubeWindow = window as typeof window & YouTubeIframeApi;
  youtubeWindow.YT = {
    Player: class implements YouTubeEmbedPlayer {
      constructor(_element: unknown, options: YouTubePlayerOptions) {
        record.ready = options.events?.onReady;
      }
      playVideo() {
        record.playCount++;
      }
      pauseVideo() {}
      seekTo() {}
      cueVideoById(cue: YouTubeCueOptions) {
        record.cues.push(cue);
      }
      getCurrentTime() {
        return 0;
      }
      getPlayerState() {
        return -1;
      }
      destroy() {}
    },
  };
  youtubeWindow.onYouTubeIframeAPIReady();
}
