import { useCallback, useState } from "react";
import {
  type MountYouTubePlayer,
  mountYouTubePlayer,
  type YouTubeEmbedPlayer,
} from "../lib/youtube-iframe-api.ts";

/**
 * A player that lives as long as the element its ref is attached to. Only the
 * first render's options are used, so callers switch videos with
 * `cueVideoById` rather than getting a new player. Without options, the player
 * starts empty.
 */
export function useYouTubePlayer(options?: {
  youtubeId: string;
  playFrom?: number;
}) {
  return useMountedPlayer(({ element, onReady }) =>
    mountYouTubePlayer({
      element,
      videoId: options?.youtubeId,
      // `start` takes whole seconds
      playerVars:
        options?.playFrom === undefined
          ? undefined
          : { start: Math.floor(options.playFrom), autoplay: 1 },
      onReady,
    }),
  );
}

/**
 * A player from `mount` that lives as long as the element its ref is attached
 * to. Only the first render's `mount` is used.
 */
export function useMountedPlayer(mount: MountYouTubePlayer) {
  const [player, setPlayer] = useState<YouTubeEmbedPlayer>();

  const ref = useCallback((element: HTMLDivElement) => {
    const mounted = mount({ element, onReady: setPlayer });
    return () => {
      mounted.dispose();
      setPlayer(undefined);
    };
  }, []);

  return { ref, player };
}
