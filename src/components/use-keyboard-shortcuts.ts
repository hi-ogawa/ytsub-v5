import { useEffect, useEffectEvent } from "react";
import { matchKeyboardEvent } from "../utils/keyboard-shortcut.ts";

/** The page's actions, keyed by shortcut, such as `k` (`matchKeyboardEvent`) */
type KeyboardShortcuts = Partial<Record<string, () => void>>;

/**
 * Runs the action for each key pressed while the page has focus. After a click
 * on the YouTube player, its iframe has focus and the page sees no keys, so the
 * embed's own keys answer instead, such as k, which plays or pauses there too.
 *
 * Keys typed into a text field, pressed while a menu or dialog is open, or
 * repeated while held down are left alone.
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcuts) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || isTyping(event)) {
      return;
    }
    if (document.querySelector("[role='menu'], [role='dialog']")) {
      return;
    }
    for (const [shortcut, action] of Object.entries(shortcuts)) {
      if (action && matchKeyboardEvent(event, shortcut)) {
        event.preventDefault();
        action();
        return;
      }
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function isTyping(event: KeyboardEvent) {
  const target = event.target;
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement)
  );
}
