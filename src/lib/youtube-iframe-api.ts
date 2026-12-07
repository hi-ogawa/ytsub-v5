// YouTube's IFrame API, which the web app's pages and the player page run.
// The extension's pages can't run it and frame the player page instead.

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
  /** Absent for an empty player, which shows nothing until a video is cued */
  videoId?: string;
  width?: string;
  height?: string;
  playerVars?: { start?: number; autoplay?: 0 | 1 };
  events?: {
    onReady?: () => void;
    onStateChange?: (event: { data: number }) => void;
  };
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

/**
 * Creates an empty player in `element` and calls `onReady` once it can take
 * commands. The host app supplies it, because the web app runs the IFrame API
 * in its page while the extension frames the player page.
 */
export type MountYouTubePlayer = (options: {
  element: HTMLElement;
  onReady: (player: YouTubeEmbedPlayer) => void;
}) => { dispose(): void };

// --- Loader (singleton) ---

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

// --- Player ---

/** Create a player in `element` once the API loads, and destroy it on `dispose` */
export function mountYouTubePlayer({
  element,
  videoId,
  playerVars,
  onStateChange,
  onReady,
}: {
  element: HTMLElement;
  videoId?: string;
  playerVars?: YouTubePlayerOptions["playerVars"];
  onStateChange?: (state: number) => void;
  onReady: (player: YouTubeEmbedPlayer) => void;
}): { dispose(): void } {
  let disposed = false;
  let player: YouTubeEmbedPlayer | undefined;

  const initialize = async () => {
    const YT = await loadYoutubeIframeApi();
    if (disposed) {
      return;
    }
    player = await createYouTubePlayer({
      YT,
      element,
      videoId,
      playerVars,
      onStateChange,
    });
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
  onStateChange,
}: {
  YT: YouTubeIframeApi["YT"];
  element: HTMLElement;
  videoId?: string;
  playerVars?: YouTubePlayerOptions["playerVars"];
  onStateChange?: (state: number) => void;
}): Promise<YouTubeEmbedPlayer> {
  return new Promise((resolve) => {
    const player = new YT.Player(element, {
      // The API throws "Invalid video id" on the key set to undefined, but
      // leaving it out gives an empty player
      ...(videoId === undefined ? {} : { videoId }),
      width: "100%",
      height: "100%",
      playerVars,
      events: {
        onReady: () => resolve(player),
        onStateChange: onStateChange && ((event) => onStateChange(event.data)),
      },
    });
  });
}
