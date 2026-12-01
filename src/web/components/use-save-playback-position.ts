import { useEffect } from "react";
import type { YouTubeIframePlayer } from "../../components/youtube-player.tsx";
import { savePlaybackPosition } from "../playback-positions.ts";

/**
 * Save the playback position every few seconds while playing, when playback
 * stops, and when the page hides, since a phone can discard a hidden page
 * without warning.
 */
export function useSavePlaybackPosition(
  youtubeId: string,
  player?: YouTubeIframePlayer,
) {
  useEffect(() => {
    if (!player) {
      return;
    }
    const save = () => {
      // Unstarted or cued: there is nothing new to save, and the time can
      // read 0 rather than where the player starts
      const state = player.getPlayerState();
      if (state === -1 || state === 5) {
        return;
      }
      savePlaybackPosition(youtubeId, {
        time: player.getCurrentTime(),
        duration: player.getDuration(),
      });
    };
    const saveWhilePlaying = () => {
      if (player.getPlayerState() === 1) {
        save();
      }
    };
    // Paused or ended
    const saveOnStop = (event: { data: number }) => {
      if (event.data === 2 || event.data === 0) {
        save();
      }
    };
    const saveOnHide = () => {
      if (document.visibilityState === "hidden") {
        save();
      }
    };
    const interval = setInterval(saveWhilePlaying, 5000);
    player.addEventListener("onStateChange", saveOnStop);
    document.addEventListener("visibilitychange", saveOnHide);
    window.addEventListener("pagehide", save);
    return () => {
      clearInterval(interval);
      player.removeEventListener("onStateChange", saveOnStop);
      document.removeEventListener("visibilitychange", saveOnHide);
      window.removeEventListener("pagehide", save);
    };
  }, [youtubeId, player]);
}
