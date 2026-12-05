import { expect, test } from "vitest";
import { matchKeyboardEvent } from "./keyboard-shortcut.ts";

const NO_MODIFIERS = {
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
};

function press(
  key: string,
  code: string,
  modifiers: Partial<typeof NO_MODIFIERS> = {},
) {
  return { key, code, ...NO_MODIFIERS, ...modifiers };
}

test(matchKeyboardEvent, () => {
  // Letters match the physical key under any layout
  expect(matchKeyboardEvent(press("k", "KeyK"), "k")).toBe(true);
  expect(matchKeyboardEvent(press("ㅏ", "KeyK"), "k")).toBe(true);
  expect(matchKeyboardEvent(press("j", "KeyJ"), "k")).toBe(false);
  expect(matchKeyboardEvent(press("K", "KeyK", { shiftKey: true }), "k")).toBe(
    false,
  );
  expect(matchKeyboardEvent(press("1", "Digit1"), "1")).toBe(true);

  // Unlisted modifiers must be released, and Ctrl matches Command
  expect(matchKeyboardEvent(press("k", "KeyK", { altKey: true }), "k")).toBe(
    false,
  );
  expect(
    matchKeyboardEvent(press("z", "KeyZ", { ctrlKey: true }), "Ctrl+Z"),
  ).toBe(true);
  expect(
    matchKeyboardEvent(press("z", "KeyZ", { metaKey: true }), "Ctrl+Z"),
  ).toBe(true);
  expect(matchKeyboardEvent(press("z", "KeyZ"), "Ctrl+Z")).toBe(false);

  // Other characters match what is typed, with or without Shift
  expect(
    matchKeyboardEvent(press("{", "BracketLeft", { shiftKey: true }), "{"),
  ).toBe(true);
  expect(matchKeyboardEvent(press("[", "BracketLeft"), "{")).toBe(false);

  // Names match the code
  expect(matchKeyboardEvent(press(" ", "Space"), "Space")).toBe(true);
  expect(matchKeyboardEvent(press("ArrowLeft", "ArrowLeft"), "Space")).toBe(
    false,
  );
});
