import { useEffect, useRef, useState, type RefCallback } from "react";

// --- YouTube IFrame API types ---

declare let YT: {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: { start?: number; autoplay?: 0 | 1 };
      events?: { onReady?: () => void };
    },
  ) => YouTubeIframePlayer;
};

export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  destroy(): void;
}

/** The IFrame API player, with more than the caption panel needs */
export interface YouTubeIframePlayer extends YTPlayer {
  getDuration(): number;
  addEventListener(
    event: "onStateChange",
    listener: (event: { data: number }) => void,
  ): void;
  removeEventListener(
    event: "onStateChange",
    listener: (event: { data: number }) => void,
  ): void;
}

// --- YouTube IFrame API loader (singleton) ---

let iframeApiPromise: Promise<void> | undefined;

function loadYoutubeIframeApi(): Promise<void> {
  if (iframeApiPromise) {
    return iframeApiPromise;
  }
  iframeApiPromise = new Promise<void>((resolve) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
    (window as unknown as Record<string, unknown>).onYouTubeIframeAPIReady =
      () => resolve();
  });
  return iframeApiPromise;
}

// --- Hook ---

export function useYouTubePlayer(
  youtubeId?: string,
  options?: { start?: number; autoplay?: boolean },
) {
  const [player, setPlayer] = useState<YouTubeIframePlayer>();
  const playerRef = useRef<YouTubeIframePlayer>(undefined);

  const ref: RefCallback<HTMLDivElement> = (element) => {
    if (!element || !youtubeId || playerRef.current) {
      return;
    }
    loadYoutubeIframeApi().then(() => {
      const p = new YT.Player(element, {
        videoId: youtubeId,
        width: "100%",
        height: "100%",
        // `start` takes whole seconds
        playerVars:
          options?.start === undefined
            ? undefined
            : {
                start: Math.floor(options.start),
                autoplay: options.autoplay ? 1 : 0,
              },
        events: {
          onReady: () => {
            playerRef.current = p;
            setPlayer(p);
          },
        },
      });
    });
  };

  useEffect(() => {
    return () => {
      playerRef.current?.destroy();
      playerRef.current = undefined;
    };
  }, []);

  return { ref, player };
}
