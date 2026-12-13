import { ExternalLink, Trash2 } from "lucide-react";
import { useImperativeHandle, useRef } from "react";
import type { MergedCaption } from "../lib/caption-merge.ts";
import type { CaptionSessionBookmark } from "../lib/caption-session-bookmarks.ts";
import { flashHighlight } from "../lib/flash-highlight.ts";
import { formatBookmarkReference } from "../lib/reference-link.ts";
import { CopyButton } from "./copy-button.tsx";
import { RepeatToggle } from "./repeat-toggle.tsx";
import { cn } from "./ui/utils.ts";

export type BookmarksListHandle = {
  scrollToBookmark: (
    bookmarkId: string,
    options?: { behavior?: ScrollBehavior },
  ) => void;
};

export function CaptionSessionBookmarksList({
  ref,
  bookmarks,
  rows,
  languages,
  currentIndex,
  isPlaying,
  repeatIndex,
  getReferenceUrl,
  onClickBookmark,
  onToggleRepeat,
  onDeleteBookmark,
  onGoToCaption,
}: {
  ref: React.Ref<BookmarksListHandle>;
  bookmarks: CaptionSessionBookmark[];
  rows: MergedCaption[];
  /** Language codes of the two caption tracks, indexed by side */
  languages: [string, string];
  currentIndex?: number;
  isPlaying: boolean;
  repeatIndex?: number;
  getReferenceUrl: (time: number) => string;
  onClickBookmark: (bookmark: CaptionSessionBookmark) => void;
  onToggleRepeat: (captionIndex: number) => void;
  onDeleteBookmark: (id: string) => void;
  onGoToCaption: (captionIndex: number) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    scrollToBookmark: (bookmarkId, options) => {
      const element = scrollRef.current?.querySelector(
        `[data-bookmark-id="${bookmarkId}"]`,
      ) as HTMLElement | null;
      if (element) {
        element.scrollIntoView({
          behavior: options?.behavior ?? "smooth",
          block: "center",
        });
        flashHighlight(element);
      }
    },
  }));

  return (
    <div ref={scrollRef} className="flex flex-col gap-1.5 p-1.5">
      {bookmarks.map((bookmark, index) => (
        <BookmarkCard
          key={bookmark.id}
          bookmark={bookmark}
          bookmarkNumber={index + 1}
          caption={rows[bookmark.captionIndex]}
          languages={languages}
          isCurrent={bookmark.captionIndex === currentIndex}
          isPlaying={bookmark.captionIndex === currentIndex && isPlaying}
          isRepeating={bookmark.captionIndex === repeatIndex}
          getReferenceUrl={getReferenceUrl}
          onClick={onClickBookmark}
          onToggleRepeat={onToggleRepeat}
          onDelete={onDeleteBookmark}
          onGoToCaption={onGoToCaption}
        />
      ))}
    </div>
  );
}

function BookmarkCard({
  bookmark,
  bookmarkNumber,
  caption,
  languages,
  isCurrent,
  isPlaying,
  isRepeating,
  getReferenceUrl,
  onClick,
  onToggleRepeat,
  onDelete,
  onGoToCaption,
}: {
  bookmark: CaptionSessionBookmark;
  bookmarkNumber: number;
  caption?: MergedCaption;
  languages: [string, string];
  isCurrent: boolean;
  isPlaying: boolean;
  isRepeating: boolean;
  getReferenceUrl: (time: number) => string;
  onClick: (bookmark: CaptionSessionBookmark) => void;
  onToggleRepeat: (captionIndex: number) => void;
  onDelete: (id: string) => void;
  onGoToCaption: (captionIndex: number) => void;
}) {
  return (
    <div
      data-bookmark-id={bookmark.id}
      aria-current={isCurrent || undefined}
      className={cn(
        "flex cursor-pointer flex-col gap-1 border p-2 text-(length:--caption-text-size) leading-(--text-sm--line-height) hover:bg-muted",
        isPlaying && "ring-2 ring-ring",
        isCurrent ? "border-ring" : "border-border",
      )}
      onClick={() => onClick(bookmark)}
    >
      <div className="flex items-start gap-1">
        <span className="shrink-0 text-xs text-muted-foreground">
          #{bookmarkNumber}
        </span>
        <div className="flex-1 font-medium" lang={languages[bookmark.side]}>
          {bookmark.text}
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {formatTimestamp(bookmark.timestamp)}
        </span>
        {caption && (
          <RepeatToggle
            className="-mt-0.5 shrink-0 text-muted-foreground"
            isRepeating={isRepeating}
            onToggle={() => onToggleRepeat(bookmark.captionIndex)}
          />
        )}
      </div>
      {bookmark.translation && (
        <div className="text-muted-foreground">{bookmark.translation}</div>
      )}
      {bookmark.etymology && (
        <div className="text-muted-foreground">{bookmark.etymology}</div>
      )}
      {bookmark.notes && (
        <div className="text-muted-foreground">{bookmark.notes}</div>
      )}
      {caption ? (
        <div className="mt-0.5 flex items-end gap-1 border-t border-border pt-1 text-muted-foreground">
          <div className="flex-1">
            <div lang={languages[0]}>{caption.text1}</div>
            <div lang={languages[1]}>{caption.text2}</div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            {!bookmark.translation && <UnfilledChip />}
            <div className="flex items-center gap-1">
              <CopyButton
                title="Copy reference"
                getText={() =>
                  formatBookmarkReference({
                    url: getReferenceUrl(bookmark.timestamp),
                    text: bookmark.text,
                    context:
                      (bookmark.side === 0 ? caption.text1 : caption.text2) ||
                      bookmark.context,
                  })
                }
              />
              <DeleteBookmarkButton bookmark={bookmark} onDelete={onDelete} />
              <button
                className="rounded p-0.5 text-muted-foreground hover:bg-border hover:text-foreground"
                title="Go to caption"
                onClick={(event) => {
                  event.stopPropagation();
                  onGoToCaption(bookmark.captionIndex);
                }}
              >
                <ExternalLink className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-1">
          {!bookmark.translation && <UnfilledChip />}
          <CopyButton
            title="Copy reference"
            getText={() =>
              formatBookmarkReference({
                url: getReferenceUrl(bookmark.timestamp),
                text: bookmark.text,
                context: bookmark.context,
              })
            }
          />
          <DeleteBookmarkButton bookmark={bookmark} onDelete={onDelete} />
        </div>
      )}
    </div>
  );
}

function UnfilledChip() {
  return (
    <span className="rounded bg-muted px-1 text-xs text-muted-foreground">
      unfilled
    </span>
  );
}

function DeleteBookmarkButton({
  bookmark,
  onDelete,
}: {
  bookmark: CaptionSessionBookmark;
  onDelete: (id: string) => void;
}) {
  return (
    <button
      className="rounded p-0.5 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
      title="Delete bookmark"
      onClick={(event) => {
        event.stopPropagation();
        if (confirm(`Delete bookmark "${bookmark.text}"?`)) {
          onDelete(bookmark.id);
        }
      }}
    >
      <Trash2 className="size-3.5" />
    </button>
  );
}

function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
