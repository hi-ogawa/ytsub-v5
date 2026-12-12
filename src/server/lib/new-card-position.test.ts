import { expect, test } from "vitest";
import { drawNewCardPosition } from "./new-card-position.ts";

test("a card created after half the deck was introduced lands at a uniform place among the cards waiting", () => {
  // 2,000 trials put the mean rank within 0.05 of 0.5 at about 8 standard
  // deviations. Keys drawn from (0, 1) would put the card first half the time.
  const trials = 2000;
  const waitingCount = 50;
  let rankSum = 0;
  let firstCount = 0;
  for (let trial = 0; trial < trials; trial++) {
    const positions = Array.from({ length: 2 * waitingCount }, () =>
      drawNewCardPosition({ cursor: 0 }),
    ).toSorted((a, b) => a - b);
    const introduced = positions.slice(0, waitingCount);
    const waiting = positions.slice(waitingCount);
    const position = drawNewCardPosition({ cursor: introduced.at(-1)! });
    const rank = waiting.filter((other) => other < position).length;
    rankSum += rank / waitingCount;
    if (rank === 0) {
      firstCount++;
    }
  }
  expect(Math.abs(rankSum / trials - 0.5)).toBeLessThan(0.05);
  // Uniform is 1 in 51, or about 40 of the trials
  expect(firstCount).toBeLessThan(100);
});
