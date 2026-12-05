import type { Page } from "@playwright/test";
import type {
  YouTubeIframeApi,
  YouTubePlayer,
  YouTubePlayerOptions,
} from "../src/components/youtube-player.tsx";

/**
 * Replace the web app's embedded YouTube player with one that only records
 * calls, and keep every tab of the test off www.youtube.com. The video never
 * plays, and the app gets no player until the test calls `makeReady`, as while
 * the embed loads.
 *
 * The player's box shows its video, position, state, and play count, so trace snapshots
 * show what the app asked of it between assertions. The record follows the
 * latest player, as the app creates one for each video.
 */
export async function mockYouTubePlayer(page: Page) {
  await page.context().route("https://www.youtube.com/**", async (route) => {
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
    makeReady: async () => {
      // The app creates the player once the API script loads and the video is
      // known
      await page.waitForFunction(() => window.__e2e_youtubePlayer?.ready);
      await page.evaluate(() => window.__e2e_youtubePlayer.ready!());
    },
    getPlayCount: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.playCount),
    getIsPlaying: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.isPlaying),
    getVideoId: () => page.evaluate(() => window.__e2e_youtubePlayer.videoId),
    getCurrentTime: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.currentTime),
  };
}

interface YouTubePlayerRecord {
  playCount: number;
  isPlaying: boolean;
  videoId?: string;
  currentTime: number;
  /** Set from when the app creates a player until it's made ready */
  ready?: () => void;
}

declare global {
  interface Window {
    __e2e_youtubePlayer: YouTubePlayerRecord;
  }
}

/** Runs in the page from its source text, so it can't use anything outside it */
function installIframeApi() {
  const record: YouTubePlayerRecord = {
    playCount: 0,
    isPlaying: false,
    currentTime: 0,
  };
  window.__e2e_youtubePlayer = record;
  const youtubeWindow = window as typeof window & YouTubeIframeApi;
  youtubeWindow.YT = {
    Player: class implements YouTubePlayer {
      private element: HTMLElement;
      private isReady = false;

      constructor(element: HTMLElement, options: YouTubePlayerOptions) {
        // As the real API does, which leaves the app with no player
        if (!options.videoId) {
          throw new Error("Invalid video id");
        }
        this.element = element;
        record.videoId = options.videoId;
        record.currentTime = options.playerVars?.start ?? 0;
        element.style.cssText +=
          "padding: 12px; background: #ddd; color: #222; font: 14px monospace; white-space: pre-wrap; overflow: hidden;";
        record.ready = () => {
          record.ready = undefined;
          this.isReady = true;
          this.render();
          options.events?.onReady?.();
        };
        this.render();
      }
      private render() {
        this.element.textContent = [
          "Mock YouTube player (e2e/youtube-player-mock.ts)",
          this.isReady ? "ready" : "not ready",
          record.isPlaying ? "playing" : "paused",
          `${record.videoId} at ${record.currentTime.toFixed(2)}s`,
          `playVideo calls: ${record.playCount}`,
        ].join("\n");
      }
      playVideo() {
        record.playCount++;
        record.isPlaying = true;
        this.render();
      }
      pauseVideo() {
        record.isPlaying = false;
        this.render();
      }
      seekTo(seconds: number) {
        record.currentTime = seconds;
        this.render();
      }
      getCurrentTime() {
        return record.currentTime;
      }
      getPlayerState() {
        // YT.PlayerState: PLAYING 1, PAUSED 2, UNSTARTED -1
        return record.isPlaying ? 1 : record.playCount > 0 ? 2 : -1;
      }
      destroy() {
        record.isPlaying = false;
      }
    },
  };
  youtubeWindow.onYouTubeIframeAPIReady();
}
