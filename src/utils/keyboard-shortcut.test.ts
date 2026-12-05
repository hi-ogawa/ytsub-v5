import { expect, test } from "vitest";
import { matchKeyboardShortcut } from "./keyboard-shortcut.ts";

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

test(matchKeyboardShortcut, () => {
  // Letters match the physical key under any layout
  expect(matchKeyboardShortcut(press("k", "KeyK"), "k")).toBe(true);
  expect(matchKeyboardShortcut(press("ㅏ", "KeyK"), "k")).toBe(true);
  expect(matchKeyboardShortcut(press("j", "KeyJ"), "k")).toBe(false);
  expect(
    matchKeyboardShortcut(press("K", "KeyK", { shiftKey: true }), "k"),
  ).toBe(false);
  expect(matchKeyboardShortcut(press("1", "Digit1"), "1")).toBe(true);

  // Unlisted modifiers must be released, and Ctrl matches Command
  expect(matchKeyboardShortcut(press("k", "KeyK", { altKey: true }), "k")).toBe(
    false,
  );
  expect(
    matchKeyboardShortcut(press("z", "KeyZ", { ctrlKey: true }), "Ctrl+Z"),
  ).toBe(true);
  expect(
    matchKeyboardShortcut(press("z", "KeyZ", { metaKey: true }), "Ctrl+Z"),
  ).toBe(true);
  expect(matchKeyboardShortcut(press("z", "KeyZ"), "Ctrl+Z")).toBe(false);

  // Other characters match what is typed, with or without Shift
  expect(
    matchKeyboardShortcut(press("{", "BracketLeft", { shiftKey: true }), "{"),
  ).toBe(true);
  expect(matchKeyboardShortcut(press("[", "BracketLeft"), "{")).toBe(false);

  // Names match the code
  expect(matchKeyboardShortcut(press(" ", "Space"), "Space")).toBe(true);
  expect(matchKeyboardShortcut(press("ArrowLeft", "ArrowLeft"), "Space")).toBe(
    false,
  );
});
