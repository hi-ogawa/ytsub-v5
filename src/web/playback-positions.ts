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
 * Save the playback position every second while it changes, playing or paused,
 * until the returned function is called. A phone can discard the page without
 * warning, so this doesn't wait for playback to stop or the page to hide.
 */
export function startSavingPlaybackPosition(
  youtubeId: string,
  player: YouTubeIframePlayer,
): () => void {
  let savedTime: number | undefined;
  const interval = setInterval(() => {
    // Only a playing, paused, or ended player has a position to save. While it
    // starts up, the time can read 0 rather than where the player starts.
    if (![0, 1, 2].includes(player.getPlayerState())) {
      return;
    }
    const time = player.getCurrentTime();
    if (time !== savedTime) {
      savePlaybackPosition(youtubeId, { time, duration: player.getDuration() });
      savedTime = time;
    }
  }, 1000);
  return () => clearInterval(interval);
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
