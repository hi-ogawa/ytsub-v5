import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { SKILL_PAGES } from "./ai-prompt.ts";

test("the prompt lists every page of the skill", () => {
  const pages = readdirSync(new URL("../../skills/zamak", import.meta.url), {
    recursive: true,
  }).filter((path) => String(path).endsWith(".md"));
  expect([...SKILL_PAGES].sort()).toEqual(pages.map(String).sort());
});
