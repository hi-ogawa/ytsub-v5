import { useCallback, useState } from "react";

/**
 * Whether a scroll box's content is cut off, and whether it's scrolled to the
 * end, followed as the box resizes and scrolls.
 */
export function useScrollOverflow() {
  const [overflow, setOverflow] = useState({ isCut: false, isAtEnd: true });

  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return;
    }
    const measure = () =>
      setOverflow({
        isCut: element.scrollHeight > element.clientHeight + 1,
        isAtEnd:
          element.scrollTop + element.clientHeight >= element.scrollHeight - 1,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, []);

  return { ref, ...overflow };
}
