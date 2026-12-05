type KeyboardLikeEvent = Pick<
  KeyboardEvent,
  "key" | "code" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey"
>;

/**
 * Whether the event presses the shortcut, a key with optional `Ctrl+`, `Alt+`,
 * and `Shift+` modifiers, such as `k`, `Ctrl+Z`, `Space`, or `{`. `Ctrl`
 * matches either Control or Command, and modifiers the shortcut doesn't list
 * must be released.
 *
 * A letter or digit matches its physical key, so it works under any layout,
 * such as k under a Korean layout, which types ㅏ. Another single character
 * matches the character typed, with or without Shift, since some layouts need
 * Shift to type it. A longer name, such as `Space` or `ArrowLeft`, matches
 * `KeyboardEvent.code`.
 *
 * Adapted from toy-midi's `matchKeyboardEvent`:
 * https://github.com/hi-ogawa/toy-midi/blob/5c3ffb818ff5a2f16eb6389b6daf7cfbb3ae944e/src/lib/keyboard.ts
 */
export function matchKeyboardShortcut(
  event: KeyboardLikeEvent,
  shortcut: string,
): boolean {
  const tokens = shortcut.split("+");
  const key = tokens.pop()!;
  const ctrl = tokens.includes("Ctrl");
  const alt = tokens.includes("Alt");
  const shift = tokens.includes("Shift");

  if (event.ctrlKey && event.metaKey) {
    return false;
  }
  if ((event.ctrlKey || event.metaKey) !== ctrl || event.altKey !== alt) {
    return false;
  }
  if (/^[a-z]$/i.test(key)) {
    return event.shiftKey === shift && event.code === `Key${key.toUpperCase()}`;
  }
  if (/^[0-9]$/.test(key)) {
    return event.shiftKey === shift && event.code === `Digit${key}`;
  }
  if (key.length === 1) {
    return (!shift || event.shiftKey) && event.key === key;
  }
  return event.shiftKey === shift && event.code === key;
}
