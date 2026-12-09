/** Web viewer deep link to a video at a given time in seconds. */
export function formatWebVideoUrl({
  origin,
  youtubeId,
  time,
}: {
  origin: string;
  youtubeId: string;
  time: number;
}): string {
  return `${origin}/videos/${youtubeId}?t=${Math.floor(time)}`;
}

/** YouTube watch link to a video at a given time in seconds. */
export function formatYouTubeVideoUrl({
  youtubeId,
  time,
}: {
  youtubeId: string;
  time: number;
}): string {
  return `https://www.youtube.com/watch?v=${youtubeId}&t=${Math.floor(time)}s`;
}

/** Formats a caption row reference as a link followed by its Korean line. */
export function formatCaptionReference({
  url,
  text,
}: {
  url: string;
  text: string;
}): string {
  return `${url}\n${text}`;
}

/** Formats a bookmark reference as a link followed by labeled bookmark and caption lines. */
export function formatBookmarkReference({
  url,
  text,
  context,
}: {
  url: string;
  text: string;
  context: string;
}): string {
  return context
    ? `${url}\nbookmark: ${text}\ncaption: ${context}`
    : `${url}\nbookmark: ${text}`;
}

/** Formats a selected caption span as a link followed by labeled selected and context lines. */
export function formatSelectionReference({
  url,
  text,
  context,
}: {
  url: string;
  text: string;
  context: string;
}): string {
  return context
    ? `${url}\nselected: ${text}\ncontext: ${context}`
    : `${url}\nselected: ${text}`;
}
