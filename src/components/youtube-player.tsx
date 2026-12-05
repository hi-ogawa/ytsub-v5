import { useCallback, useRef, useState } from "react";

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

let iframeApiPromise: Promise<YouTubeIframeApi["YT"]> | undefined;

/** Starts loading the API once, so a page can begin before it shows a player */
export function loadYoutubeIframeApi(): Promise<YouTubeIframeApi["YT"]> {
  if (iframeApiPromise) {
    return iframeApiPromise;
  }
  iframeApiPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
    const youtubeWindow = window as typeof window & YouTubeIframeApi;
    youtubeWindow.onYouTubeIframeAPIReady = () => resolve(youtubeWindow.YT);
  });
  return iframeApiPromise;
}

// --- Hook ---

/**
 * A player that lives as long as the element its ref is attached to. It is
 * created from the options current when the element mounts, so callers switch
 * videos with `cueVideoById` rather than getting a new player, and the hook can
 * sit above an element that comes and goes.
 */
export function useYouTubePlayer(options: {
  youtubeId?: string;
  playFrom?: number;
}) {
  const [player, setPlayer] = useState<YouTubeEmbedPlayer>();
  // Read by the ref callback, which stays stable so a re-render keeps the player
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const ref = useCallback((element: HTMLDivElement) => {
    const { youtubeId, playFrom } = optionsRef.current;
    if (!youtubeId) {
      return;
    }
    const mounted = mountYouTubePlayer({
      element,
      videoId: youtubeId,
      // `start` takes whole seconds
      playerVars:
        playFrom === undefined
          ? undefined
          : { start: Math.floor(playFrom), autoplay: 1 },
      onReady: setPlayer,
    });
    return () => {
      mounted.dispose();
      setPlayer(undefined);
    };
  }, []);

  return { ref, player };
}

/** Create a player in `element` once the API loads, and destroy it on `dispose` */
function mountYouTubePlayer({
  element,
  videoId,
  playerVars,
  onReady,
}: {
  element: HTMLElement;
  videoId: string;
  playerVars?: YouTubePlayerOptions["playerVars"];
  onReady: (player: YouTubeEmbedPlayer) => void;
}): { dispose(): void } {
  let disposed = false;
  let player: YouTubeEmbedPlayer | undefined;

  const initialize = async () => {
    const YT = await loadYoutubeIframeApi();
    if (disposed) {
      return;
    }
    player = await createYouTubePlayer({ YT, element, videoId, playerVars });
    if (disposed) {
      player.destroy();
      player = undefined;
      return;
    }
    onReady(player);
  };
  void initialize();

  return {
    dispose() {
      disposed = true;
      player?.destroy();
      player = undefined;
    },
  };
}

/** Create a player, resolving once it's ready */
function createYouTubePlayer({
  YT,
  element,
  videoId,
  playerVars,
}: {
  YT: YouTubeIframeApi["YT"];
  element: HTMLElement;
  videoId: string;
  playerVars?: YouTubePlayerOptions["playerVars"];
}): Promise<YouTubeEmbedPlayer> {
  return new Promise((resolve) => {
    const player = new YT.Player(element, {
      videoId,
      width: "100%",
      height: "100%",
      playerVars,
      events: { onReady: () => resolve(player) },
    });
  });
}
