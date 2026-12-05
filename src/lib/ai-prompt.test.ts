import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { AI_TASKS } from "./ai-prompt.ts";

test.each(AI_TASKS)(
  "$label prompt links skill pages that exist",
  ({ pages }) => {
    for (const page of pages) {
      expect(
        existsSync(new URL(`../../skills/zamak/${page}`, import.meta.url)),
      ).toBe(true);
    }
  },
);
