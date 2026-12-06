import { DAY_MS, HOUR_MS, MINUTE_MS } from "./date.ts";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * DAY_MS],
  ["month", 30 * DAY_MS],
  ["week", 7 * DAY_MS],
  ["day", DAY_MS],
  ["hour", HOUR_MS],
  ["minute", MINUTE_MS],
];

const relativeTimeFormat = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
});

/** Format a time as "3 days ago", in the largest unit that fits */
export function formatRelativeTime(
  time: string,
  now: number = Date.now(),
): string {
  const diff = new Date(time).getTime() - now;
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) {
      return relativeTimeFormat.format(Math.trunc(diff / ms), unit);
    }
  }
  return "just now";
}
