import { DAY_MS, HOUR_MS, MINUTE_MS } from "./date.ts";

const UNITS: [string, number][] = [
  ["y", 365 * DAY_MS],
  ["mo", 30 * DAY_MS],
  ["d", DAY_MS],
  ["h", HOUR_MS],
  ["m", MINUTE_MS],
];

/** Format milliseconds as "10m" or "1.5mo", in the largest unit that fits */
export function formatDuration(duration: number): string {
  for (const [unit, ms] of UNITS) {
    if (duration >= ms) {
      return `${Math.round((duration / ms) * 10) / 10}${unit}`;
    }
  }
  return "<1m";
}

/** Format a wait as "in 5 minutes" or "in 2 hours", rounded up to a whole minute */
export function formatTimeUntil(duration: number): string {
  const format = new Intl.RelativeTimeFormat("en");
  const minutes = Math.max(1, Math.ceil(duration / MINUTE_MS));
  return minutes < 60
    ? format.format(minutes, "minute")
    : format.format(Math.round(minutes / 60), "hour");
}
