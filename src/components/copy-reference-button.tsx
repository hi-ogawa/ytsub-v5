import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Copies a formatted reference to the clipboard without triggering parent clicks. */
export function CopyReferenceButton({
  getText,
  title = "Copy reference",
  revealOnHover,
  className,
}: {
  getText: () => string;
  title?: string;
  /** Hide until the parent `.group` is hovered or the button is focused */
  revealOnHover?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  function copyReference() {
    navigator.clipboard.writeText(getText());
    setCopied(true);
    if (timerRef.current !== undefined) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      className={[
        "rounded p-0.5 text-muted-foreground hover:bg-border hover:text-foreground",
        revealOnHover &&
          !copied &&
          "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      title={copied ? "Copied" : title}
      aria-label={title}
      onMouseDown={(event) => {
        // Keeps an active text selection intact until onClick reads it.
        event.preventDefault();
      }}
      onClick={(event) => {
        event.stopPropagation();
        copyReference();
      }}
    >
      {copied ? (
        <Check className="size-3.5 text-green-500" />
      ) : (
        <Copy className="size-3.5" />
      )}
    </button>
  );
}
