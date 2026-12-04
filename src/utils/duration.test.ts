import { expect, test } from "vitest";
import { formatDuration } from "./duration.ts";

test(formatDuration, () => {
  const minute = 60_000;
  const day = 24 * 60 * minute;
  expect(formatDuration(30_000)).toBe("<1m");
  expect(formatDuration(10 * minute)).toBe("10m");
  expect(formatDuration(90 * minute)).toBe("1.5h");
  expect(formatDuration(day)).toBe("1d");
  expect(formatDuration(29 * day)).toBe("29d");
  expect(formatDuration(45 * day)).toBe("1.5mo");
  expect(formatDuration(400 * day)).toBe("1.1y");
});
