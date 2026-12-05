import { expect, test } from "vitest";
import { matchKeyboardEvent } from "./keyboard-shortcut.ts";

test(matchKeyboardEvent, () => {
  // oxfmt-ignore
  const cases = [
    // key | code | held modifier | shortcut => match
    ["k",         "KeyK",        "",      "k",      true,  "letter"],
    ["ㅏ",        "KeyK",        "",      "k",      true,  "letter under a Korean layout"],
    ["j",         "KeyJ",        "",      "k",      false, "other letter"],
    ["K",         "KeyK",        "Shift", "k",      false, "unlisted Shift"],
    ["k",         "KeyK",        "Alt",   "k",      false, "unlisted Alt"],
    ["1",         "Digit1",      "",      "1",      true,  "digit"],
    ["z",         "KeyZ",        "Ctrl",  "Ctrl+Z", true,  "Ctrl"],
    ["z",         "KeyZ",        "Meta",  "Ctrl+Z", true,  "Command for Ctrl"],
    ["z",         "KeyZ",        "",      "Ctrl+Z", false, "missing Ctrl"],
    ["{",         "BracketLeft", "Shift", "{",      true,  "character typed with Shift"],
    ["[",         "BracketLeft", "",      "{",      false, "other character"],
    [" ",         "Space",       "",      "Space",  true,  "name"],
    ["ArrowLeft", "ArrowLeft",   "",      "Space",  false, "other name"],
  ] as const;

  for (const [key, code, modifier, shortcut, expected, note] of cases) {
    const event = {
      key,
      code,
      shiftKey: modifier === "Shift",
      altKey: modifier === "Alt",
      ctrlKey: modifier === "Ctrl",
      metaKey: modifier === "Meta",
    };
    expect.soft(matchKeyboardEvent(event, shortcut), note).toBe(expected);
  }
});
