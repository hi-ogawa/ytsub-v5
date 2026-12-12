import { useEffect, useState } from "react";
import type { MergedCaption } from "../lib/caption-merge.ts";
import type { CaptionPanelRuntime } from "../lib/caption-panel-runtime.ts";
import {
  type BookmarkSelection,
  extractBookmarkSelection,
} from "../lib/caption-session-bookmarks.ts";
import { getSelectionAt } from "../utils/get-selection.ts";

/**
 * Tracks text selected inside `containerRef` within a caption row.
 */
export function useCaptionSelection(
  containerRef: React.RefObject<HTMLElement | null>,
) {
  const [selection, setSelection] = useState<BookmarkSelection>();

  useEffect(() => {
    const handler = () => {
      const sel = getSelectionAt(containerRef.current) ?? undefined;
      setSelection(sel ? extractBookmarkSelection(sel) : undefined);
    };
    document.addEventListener("selectionchange", handler);
    return () => document.removeEventListener("selectionchange", handler);
  }, []);

  function clear() {
    getSelectionAt(containerRef.current)?.removeAllRanges();
    setSelection(undefined);
  }

  return { selection, clear };
}

/**
 * Tracks text selected inside `contentRef` as a bookmark candidate, and
 * creates the bookmark from it on `create()`.
 */
export function useBookmarkSelection({
  contentRef,
  runtime,
  rows,
  onCreated,
}: {
  contentRef: React.RefObject<HTMLElement | null>;
  runtime: CaptionPanelRuntime;
  rows: MergedCaption[];
  /** Called once the new bookmark is saved */
  onCreated: () => void;
}) {
  const { selection, clear: cancel } = useCaptionSelection(contentRef);

  function create() {
    if (!selection) {
      return;
    }
    const row = rows[selection.captionIndex];
    if (!row) {
      return;
    }
    runtime
      .createBookmarks([
        {
          ...selection,
          timestamp: row.begin,
          context: selection.side === 0 ? row.text1 : row.text2,
        },
      ])
      .then(onCreated);
    cancel();
  }

  return { selection, create, cancel };
}
