import { useEffect, useRef, useState } from "react";

/**
 * A flag that stays active for `durationMs` after the last `trigger()`. It is
 * read on demand rather than held in state, so triggering never re-renders.
 */
export function useTimedFlag(durationMs: number) {
  const [flag] = useState(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return {
      isActive: () => timer !== undefined,
      trigger: () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          timer = undefined;
        }, durationMs);
      },
      clear: () => {
        clearTimeout(timer);
        timer = undefined;
      },
    };
  });

  useEffect(() => flag.clear, [flag]);

  return flag;
}

/**
 * A boolean state that stays true for `durationMs` after the last `trigger()`,
 * clearing its timer on re-trigger and unmount.
 */
export function useTimedState(durationMs: number): [boolean, () => void] {
  const [active, setActive] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  function trigger() {
    setActive(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setActive(false), durationMs);
  }

  return [active, trigger];
}
