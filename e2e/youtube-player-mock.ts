import { expect, type Page } from "@playwright/test";
import type {
  YouTubeCueOptions,
  YouTubeEmbedPlayer,
  YouTubeIframeApi,
  YouTubePlayerOptions,
} from "../src/lib/youtube-iframe-api.ts";

/**
 * Replace the web app's embedded YouTube player with one that only records
 * calls, and keep every tab of the test off www.youtube.com. The video never
 * plays, and the app gets no player until the test calls `makeReady`, as while
 * the embed loads.
 *
 * The player's box shows its video, position, state, and play count, so trace snapshots
 * show what the app asked of it between assertions.
 *
 * The player runs in the page, or in the frame that `frameSelector` finds,
 * such as the player page that the extension frames.
 */
export async function mockYouTubePlayer(
  page: Page,
  options?: { frameSelector?: string },
) {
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

  const getFrame = async () =>
    options?.frameSelector
      ? (await page.locator(options.frameSelector).elementHandle())!
          .contentFrame()
          .then((frame) => frame!)
      : page.mainFrame();

  return {
    makeReady: async () => {
      const frame = await getFrame();
      // The waits poll from the test, because Chrome throttles timers and
      // animation frames in an off-screen cross-origin frame, such as the
      // player page before a reveal, which stalls `waitForFunction`.
      // The app creates the player once the API script loads.
      await expect
        .poll(() => frame.evaluate(() => !!window.__e2e_youtubePlayer?.ready))
        .toBe(true);
      await frame.evaluate(() => window.__e2e_youtubePlayer.ready!());
      // The caption panel takes the player in an effect after a render, so a
      // key pressed before then wouldn't reach the player
      await expect
        .poll(() => frame.evaluate(() => !!window.__e2e_youtubePlayer.followed))
        .toBe(true);
    },
    getPlayCount: async () =>
      (await getFrame()).evaluate(() => window.__e2e_youtubePlayer.playCount),
    getIsPlaying: async () =>
      (await getFrame()).evaluate(() => window.__e2e_youtubePlayer.isPlaying),
    getLastCue: async () =>
      (await getFrame()).evaluate(() => window.__e2e_youtubePlayer.cues.at(-1)),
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
      private events: YouTubePlayerOptions["events"];
      private isReady = false;
      private videoId?: string;
      private currentTime: number;

      constructor(element: HTMLElement, options: YouTubePlayerOptions) {
        // As the real API does, which leaves the app with no player
        if ("videoId" in options && options.videoId === undefined) {
          throw new Error("Invalid video id");
        }
        this.element = element;
        this.events = options.events;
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
        // As the real API does once the new video is cued (YT.PlayerState.CUED 5)
        setTimeout(() => this.events?.onStateChange?.({ data: 5 }));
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
