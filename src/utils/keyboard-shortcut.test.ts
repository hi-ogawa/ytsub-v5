import { expect, test } from "vitest";
import { matchKeyboardEvent } from "./keyboard-shortcut.ts";

test(matchKeyboardEvent, () => {
  // oxfmt-ignore
  const cases = [
    // shortcut | key | code | held modifier => match
    ["k",      "k",         "KeyK",        "",      true,  "letter"],
    ["k",      "ㅏ",        "KeyK",        "",      true,  "letter under a Korean layout"],
    ["k",      "j",         "KeyJ",        "",      false, "other letter"],
    ["k",      "K",         "KeyK",        "Shift", false, "unlisted Shift"],
    ["k",      "k",         "KeyK",        "Alt",   false, "unlisted Alt"],
    ["1",      "1",         "Digit1",      "",      true,  "digit"],
    ["Ctrl+Z", "z",         "KeyZ",        "Ctrl",  true,  "Ctrl"],
    ["Ctrl+Z", "z",         "KeyZ",        "Meta",  true,  "Command for Ctrl"],
    ["Ctrl+Z", "z",         "KeyZ",        "",      false, "missing Ctrl"],
    ["{",      "{",         "BracketLeft", "Shift", true,  "character typed with Shift"],
    ["{",      "[",         "BracketLeft", "",      false, "other character"],
    ["Space",  " ",         "Space",       "",      true,  "name"],
    ["Space",  "ArrowLeft", "ArrowLeft",   "",      false, "other name"],
  ] as const;

  for (const [shortcut, key, code, modifier, expected, note] of cases) {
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
