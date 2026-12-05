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
 * The player is an iframe, as the real embed is, so a click on it moves focus
 * out of the page. Its box shows its video, position, state, and play count, so
 * trace snapshots show what the app asked of it between assertions.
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
      private frame: HTMLIFrameElement;
      private isReady = false;
      private videoId: string;
      private currentTime: number;

      constructor(element: HTMLElement, options: YouTubePlayerOptions) {
        this.videoId = options.videoId;
        this.currentTime = options.playerVars?.start ?? 0;
        // Without a `src`, the iframe keeps its initial same-origin document
        this.frame = document.createElement("iframe");
        this.frame.style.cssText =
          "width: 100%; height: 100%; border: 0; background: #ddd;";
        element.replaceChildren(this.frame);
        this.frame.contentDocument!.body.style.cssText =
          "margin: 0; padding: 12px; color: #222; font: 14px monospace; white-space: pre-wrap; overflow: hidden;";
        record.ready = () => {
          this.isReady = true;
          this.render();
          options.events?.onReady?.();
        };
        this.render();
      }
      private render() {
        this.frame.contentDocument!.body.textContent = [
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
        // YT.PlayerState: PLAYING 1, PAUSED 2, UNSTARTED -1
        return record.isPlaying ? 1 : record.playCount > 0 ? 2 : -1;
      }
      destroy() {}
    },
  };
  youtubeWindow.onYouTubeIframeAPIReady();
}
