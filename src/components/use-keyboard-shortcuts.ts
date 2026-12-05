import { useEffect, useRef } from "react";

/** The page's actions, keyed by `KeyboardEvent.key` */
type KeyboardShortcuts = Partial<Record<string, () => void>>;

/**
 * Runs the action for each key pressed anywhere on the page, for pages that
 * embed the YouTube player in an iframe. The embed's own keys are off
 * (`disablekb`), and a click on the video moves focus into the iframe, which
 * blurs the window, so the page takes focus back for the next key press.
 *
 * Keys typed into a text field, pressed while a menu or dialog is open, or
 * pressed with Ctrl, Cmd, or Alt are left alone.
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcuts) {
  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) {
        return;
      }
      if (document.querySelector("[role='menu'], [role='dialog']")) {
        return;
      }
      const action = shortcutsRef.current[event.key];
      if (action) {
        event.preventDefault();
        action();
      }
    }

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
