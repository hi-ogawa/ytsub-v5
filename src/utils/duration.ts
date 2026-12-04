const UNITS: [string, number][] = [
  ["y", 365 * 24 * 60 * 60 * 1000],
  ["mo", 30 * 24 * 60 * 60 * 1000],
  ["d", 24 * 60 * 60 * 1000],
  ["h", 60 * 60 * 1000],
  ["m", 60 * 1000],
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
