import { z } from "zod";

const STORAGE_KEY = "zamak:playback-positions";
const MAX_ENTRIES = 50;
/** A video watched past this fraction starts over instead of resuming. */
const FINISHED_FRACTION = 0.95;

const positionsSchema = z
  .record(z.string(), z.object({ time: z.number(), savedAt: z.number() }))
  .catch({});

type PlaybackPositions = z.infer<typeof positionsSchema>;

/** The saved playback time of a video on this device, if any. */
export function getPlaybackPosition(youtubeId: string): number | undefined {
  return readPositions()[youtubeId]?.time;
}

/**
 * Save the playback time of a video, or forget it once the video is nearly
 * finished, keeping only the most recently saved videos.
 */
export function savePlaybackPosition(
  youtubeId: string,
  { time, duration }: { time: number; duration: number },
): void {
  const positions = readPositions();
  delete positions[youtubeId];
  if (time < duration * FINISHED_FRACTION) {
    positions[youtubeId] = { time, savedAt: Date.now() };
  }
  const kept = Object.entries(positions)
    .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    .slice(0, MAX_ENTRIES);
  writePositions(Object.fromEntries(kept));
}

// Each save reads the entry again rather than keeping it in a store, so tabs
// playing different videos don't overwrite each other's positions.

function readPositions(): PlaybackPositions {
  let stored: unknown;
  try {
    const json = localStorage.getItem(STORAGE_KEY);
    stored = json === null ? undefined : JSON.parse(json);
  } catch {}
  return positionsSchema.parse(stored);
}

function writePositions(positions: PlaybackPositions): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
  } catch {
    // Storage can be disabled, and the viewer then starts from the beginning.
  }
}
