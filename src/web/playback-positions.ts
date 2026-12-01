import { captionPanelPreferences } from "../lib/caption-panel-preferences.ts";

const MAX_ENTRIES = 50;
/** A video watched past this fraction starts over instead of resuming. */
const FINISHED_FRACTION = 0.95;

/** The saved playback time of a video on this device, if any. */
export function getPlaybackPosition(youtubeId: string): number | undefined {
  return captionPanelPreferences.get().playbackPositions[youtubeId]?.time;
}

/**
 * Save the playback time of a video, or forget it once the video is nearly
 * finished, keeping only the most recently saved videos.
 */
export function savePlaybackPosition(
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
