import { useEffect, useEffectEvent } from "react";
import { matchKeyboardShortcut } from "../utils/keyboard-shortcut.ts";

/** The page's actions, keyed by shortcut, such as `k` (`matchKeyboardShortcut`) */
type KeyboardShortcuts = Partial<Record<string, () => void>>;

/**
 * Runs the action for each key pressed anywhere on the page, for pages that
 * embed the YouTube player in an iframe. The embed's own keys are off
 * (`disablekb`), and a click on the video moves focus into the iframe, which
 * blurs the window, so the page takes focus back for the next key press.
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
      if (action && matchKeyboardShortcut(event, shortcut)) {
        event.preventDefault();
        action();
        return;
      }
    }
  });

  useEffect(() => {
    function onBlur() {
      // Focus can't move again while the move into the iframe is under way
      setTimeout(() => {
        const element = document.activeElement;
        if (element instanceof HTMLIFrameElement) {
          element.blur();
          window.focus();
        }
      });
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
    };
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
