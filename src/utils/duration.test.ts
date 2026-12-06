import { expect, test } from "vitest";
import { DAY_MS, MINUTE_MS } from "./date.ts";
import { formatDuration } from "./duration.ts";

test(formatDuration, () => {
  expect(formatDuration(30_000)).toBe("<1m");
  expect(formatDuration(10 * MINUTE_MS)).toBe("10m");
  expect(formatDuration(90 * MINUTE_MS)).toBe("1.5h");
  expect(formatDuration(DAY_MS)).toBe("1d");
  expect(formatDuration(29 * DAY_MS)).toBe("29d");
  expect(formatDuration(45 * DAY_MS)).toBe("1.5mo");
  expect(formatDuration(400 * DAY_MS)).toBe("1.1y");
});
