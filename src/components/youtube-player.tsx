import { useCallback, useState } from "react";

// --- YouTube IFrame API types ---

/** The globals through which the IFrame API script and the page meet */
export interface YouTubeIframeApi {
  /** Defined by the script */
  YT: {
    Player: new (
      element: HTMLElement,
      options: YouTubePlayerOptions,
    ) => YouTubeEmbedPlayer;
  };
  /** Defined by the page, and called by the script once `YT` is usable */
  onYouTubeIframeAPIReady: () => void;
}

declare const YT: YouTubeIframeApi["YT"];

export interface YouTubePlayerOptions {
  videoId: string;
  width?: string;
  height?: string;
  playerVars?: { start?: number; autoplay?: 0 | 1 };
  events?: { onReady?: () => void };
}

export interface YouTubeCueOptions {
  videoId: string;
  startSeconds?: number;
}

export interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  destroy(): void;
}

/** The IFrame API's player, which can also switch videos */
export interface YouTubeEmbedPlayer extends YouTubePlayer {
  /** Loads the video paused at `startSeconds`, replacing the current one */
  cueVideoById(options: YouTubeCueOptions): void;
}

// --- YouTube IFrame API loader (singleton) ---

let iframeApiPromise: Promise<void> | undefined;

/** Starts loading the API once, so a page can begin before it shows a player */
export function loadYoutubeIframeApi(): Promise<void> {
  if (iframeApiPromise) {
    return iframeApiPromise;
  }
  iframeApiPromise = new Promise<void>((resolve) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
    (window as typeof window & YouTubeIframeApi).onYouTubeIframeAPIReady = () =>
      resolve();
  });
  return iframeApiPromise;
}

// --- Hook ---

/**
 * A player that lives as long as the element its ref is attached to. Only the
 * first `youtubeId` and `options` are used, so callers switch videos with
 * `cueVideoById` rather than getting a new player.
 */
export function useYouTubePlayer(
  youtubeId: string,
  options?: { playFrom?: number },
) {
  const [player, setPlayer] = useState<YouTubeEmbedPlayer>();

  // Stable, because React detaches and reattaches a new ref callback on every
  // render, which would replace the player each time
  const ref = useCallback((element: HTMLDivElement) => {
    let created: YouTubeEmbedPlayer | undefined;
    let detached = false;
    loadYoutubeIframeApi().then(() => {
      if (detached) {
        return;
      }
      created = new YT.Player(element, {
        videoId: youtubeId,
        width: "100%",
        height: "100%",
        // `start` takes whole seconds
        playerVars:
          options?.playFrom === undefined
            ? undefined
            : { start: Math.floor(options.playFrom), autoplay: 1 },
        events: {
          onReady: () => {
            if (!detached) {
              setPlayer(created);
            }
          },
        },
      });
    });
    return () => {
      detached = true;
      created?.destroy();
      setPlayer(undefined);
    };
  }, []);

  return { ref, player };
}
