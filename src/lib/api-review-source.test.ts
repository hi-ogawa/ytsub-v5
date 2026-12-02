import { afterEach, expect, test, vi } from "vitest";
import { getReviewDay } from "./api-review-source.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("a day starts at 4:00 local time", () => {
  vi.stubEnv("TZ", "Asia/Tokyo");
  expect(getReviewDay(new Date("2026-12-02T21:00:00+09:00"))).toEqual({
    start: "2026-12-01T19:00:00.000Z",
    end: "2026-12-02T19:00:00.000Z",
  });
  // Before 4:00 is still the day before
  expect(getReviewDay(new Date("2026-12-03T03:00:00+09:00"))).toEqual({
    start: "2026-12-01T19:00:00.000Z",
    end: "2026-12-02T19:00:00.000Z",
  });
});

test("a day across a daylight-saving change is 23 hours", () => {
  // Clocks in New York go from 2:00 EST to 3:00 EDT on 2026-03-08
  vi.stubEnv("TZ", "America/New_York");
  expect(getReviewDay(new Date("2026-03-08T03:30:00-04:00"))).toEqual({
    start: "2026-03-07T09:00:00.000Z",
    end: "2026-03-08T08:00:00.000Z",
  });
});
