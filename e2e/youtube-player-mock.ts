import type { Page } from "@playwright/test";
import type {
  YouTubeCueOptions,
  YouTubeEmbedPlayer,
  YouTubeIframeApi,
  YouTubePlayerOptions,
} from "../src/components/youtube-player.tsx";

/**
 * Replace the web app's embedded YouTube player with one that only records
 * calls, and keep every tab of the test off www.youtube.com. The video never
 * plays, and the app gets no player until the test calls `makeReady`, as while
 * the embed loads.
 *
 * The player's box shows its video, position, state, and play count, so trace snapshots
 * show what the app asked of it between assertions.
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
      // The app creates the player once the API script loads
      await page.waitForFunction(() => window.__e2e_youtubePlayer?.ready);
      await page.evaluate(() => window.__e2e_youtubePlayer.ready!());
      // The caption panel takes the player in an effect after a render, so a
      // key pressed before then wouldn't reach the player
      await page.waitForFunction(() => window.__e2e_youtubePlayer.followed);
    },
    getPlayCount: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.playCount),
    getIsPlaying: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.isPlaying),
    getLastCue: () =>
      page.evaluate(() => window.__e2e_youtubePlayer.cues.at(-1)),
  };
}

interface YouTubePlayerRecord {
  playCount: number;
  isPlaying: boolean;
  cues: YouTubeCueOptions[];
  /** Set once the app creates the player */
  ready?: () => void;
  /**
   * Set once the app reads the player's state, which the caption panel does
   * on every frame while it follows the player
   */
  followed?: boolean;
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
    cues: [],
  };
  window.__e2e_youtubePlayer = record;
  const youtubeWindow = window as typeof window & YouTubeIframeApi;
  youtubeWindow.YT = {
    Player: class implements YouTubeEmbedPlayer {
      private element: HTMLElement;
      private isReady = false;
      private videoId?: string;
      private currentTime: number;

      constructor(element: HTMLElement, options: YouTubePlayerOptions) {
        // As the real API does, which leaves the app with no player
        if ("videoId" in options && options.videoId === undefined) {
          throw new Error("Invalid video id");
        }
        this.element = element;
        this.videoId = options.videoId;
        this.currentTime = options.playerVars?.start ?? 0;
        element.style.cssText +=
          "padding: 12px; background: #ddd; color: #222; font: 14px monospace; white-space: pre-wrap; overflow: hidden;";
        record.ready = () => {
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
          `${this.videoId} at ${this.currentTime.toFixed(2)}s`,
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
        this.currentTime = seconds;
        this.render();
      }
      cueVideoById(cue: YouTubeCueOptions) {
        record.cues.push(cue);
        this.videoId = cue.videoId;
        this.currentTime = cue.startSeconds ?? 0;
        this.render();
      }
      getCurrentTime() {
        return this.currentTime;
      }
      getPlayerState() {
        record.followed = true;
        // YT.PlayerState: PLAYING 1, PAUSED 2, UNSTARTED -1
        return record.isPlaying ? 1 : record.playCount > 0 ? 2 : -1;
      }
      destroy() {}
    },
  };
  youtubeWindow.onYouTubeIframeAPIReady();
}
