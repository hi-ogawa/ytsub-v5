import { Check, Copy } from "lucide-react";
import { cn } from "./ui/utils.ts";
import { useTimedState } from "./use-timed-flag.ts";

/** Copies text to the clipboard without triggering parent clicks. */
export function CopyButton({
  getText,
  title = "Copy",
  revealOnHover,
  className,
}: {
  getText: () => string;
  title?: string;
  /** Hide until the parent `.group` is hovered or the button is focused */
  revealOnHover?: boolean;
  className?: string;
}) {
  const [copied, triggerCopied] = useTimedState(1500);

  function copyText() {
    navigator.clipboard.writeText(getText());
    triggerCopied();
  }

  return (
    <button
      type="button"
      className={cn(
        "rounded p-0.5 text-muted-foreground hover:bg-border hover:text-foreground",
        revealOnHover &&
          !copied &&
          "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        className,
      )}
      title={copied ? "Copied" : title}
      aria-label={title}
      onMouseDown={(event) => {
        // Keeps an active text selection intact until onClick reads it.
        event.preventDefault();
      }}
      onClick={(event) => {
        event.stopPropagation();
        copyText();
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
