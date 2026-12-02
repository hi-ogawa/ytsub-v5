import { expect, test } from "vitest";
import { getDayRange, isTimeZone } from "./time-zone.ts";

test(getDayRange, () => {
  const range = (now: string, timeZone: string) => {
    const { start, end } = getDayRange({
      now: new Date(now),
      timeZone,
      hour: 4,
    });
    return [start.toISOString(), end.toISOString()];
  };
  // 04:00 in Tokyo is 19:00 UTC the previous date
  expect(range("2026-12-02T12:00:00.000Z", "Asia/Tokyo")).toEqual([
    "2026-12-01T19:00:00.000Z",
    "2026-12-02T19:00:00.000Z",
  ]);
  // 03:59 in Tokyo still belongs to the previous day
  expect(range("2026-12-02T18:59:00.000Z", "Asia/Tokyo")).toEqual([
    "2026-12-01T19:00:00.000Z",
    "2026-12-02T19:00:00.000Z",
  ]);
  expect(range("2026-12-02T19:00:00.000Z", "Asia/Tokyo")).toEqual([
    "2026-12-02T19:00:00.000Z",
    "2026-12-03T19:00:00.000Z",
  ]);
  expect(range("2026-12-31T23:00:00.000Z", "UTC")).toEqual([
    "2026-12-31T04:00:00.000Z",
    "2027-01-01T04:00:00.000Z",
  ]);
  expect(range("2026-12-02T12:00:00.000Z", "Asia/Kolkata")).toEqual([
    "2026-12-01T22:30:00.000Z",
    "2026-12-02T22:30:00.000Z",
  ]);
  // New York moves its clocks forward at 02:00 on 2026-03-08, so the day
  // around 01:00 that night is 23 hours
  expect(range("2026-03-08T06:00:00.000Z", "America/New_York")).toEqual([
    "2026-03-07T09:00:00.000Z",
    "2026-03-08T08:00:00.000Z",
  ]);
});

test(isTimeZone, () => {
  expect(isTimeZone("Asia/Tokyo")).toBe(true);
  expect(isTimeZone("Asia/Nowhere")).toBe(false);
});
