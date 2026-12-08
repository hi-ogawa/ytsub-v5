import { expect, test } from "vitest";
import { DAY_MS, MINUTE_MS } from "./date.ts";
import { formatDuration, formatTimeUntil } from "./duration.ts";

test(formatDuration, () => {
  expect(formatDuration(30_000)).toBe("<1m");
  expect(formatDuration(10 * MINUTE_MS)).toBe("10m");
  expect(formatDuration(90 * MINUTE_MS)).toBe("1.5h");
  expect(formatDuration(DAY_MS)).toBe("1d");
  expect(formatDuration(29 * DAY_MS)).toBe("29d");
  expect(formatDuration(45 * DAY_MS)).toBe("1.5mo");
  expect(formatDuration(400 * DAY_MS)).toBe("1.1y");
});

test(formatTimeUntil, () => {
  expect(formatTimeUntil(-1000)).toBe("in 1 minute");
  expect(formatTimeUntil(30_000)).toBe("in 1 minute");
  expect(formatTimeUntil(11.5 * MINUTE_MS)).toBe("in 12 minutes");
  expect(formatTimeUntil(59 * MINUTE_MS)).toBe("in 59 minutes");
  expect(formatTimeUntil(60 * MINUTE_MS)).toBe("in 1 hour");
  expect(formatTimeUntil(150 * MINUTE_MS)).toBe("in 3 hours");
});
