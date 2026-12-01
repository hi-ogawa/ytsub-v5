import { useEffect } from "react";
import type { YouTubeIframePlayer } from "../components/youtube-player.tsx";
import { captionPanelPreferences } from "../lib/caption-panel-preferences.ts";

const MAX_ENTRIES = 50;
/** A video watched past this fraction starts over instead of resuming. */
const FINISHED_FRACTION = 0.95;

/** The saved playback time of a video on this device, if any. */
export function getPlaybackPosition(youtubeId: string): number | undefined {
  return captionPanelPreferences.get().playbackPositions[youtubeId]?.time;
}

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

/**
 * Save the playback time of a video, or forget it once the video is nearly
 * finished, keeping only the most recently saved videos.
 */
function savePlaybackPosition(
  youtubeId: string,
  { time, duration }: { time: number; duration: number },
): void {
  const { [youtubeId]: _, ...positions } =
    captionPanelPreferences.get().playbackPositions;
  if (time < duration * FINISHED_FRACTION) {
    positions[youtubeId] = { time, savedAt: Date.now() };
  }
  const kept = Object.entries(positions)
    .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    .slice(0, MAX_ENTRIES);
  captionPanelPreferences.update({
    playbackPositions: Object.fromEntries(kept),
  });
}
