import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  EllipsisVertical,
  ExternalLink,
  Undo2,
} from "lucide-react";
import {
  type RefCallback,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Link } from "react-router";
import { type Grade, Rating } from "ts-fsrs";
import { captionPanelPreferences } from "../lib/caption-panel-preferences.ts";
import {
  type CaptionSession,
  CaptionPanelRuntime,
} from "../lib/caption-panel-runtime.ts";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import {
  type ExtensionBookmark,
  indexBookmarks,
} from "../lib/extension-bookmarks.ts";
import {
  mapToReviewGroup,
  type ReviewCard,
  type RatingIntervals,
  type ReviewSource,
} from "../lib/scheduling.ts";
import type { SyncStatus, UseSync } from "../lib/sync.ts";
import { getLangCodeFromVssId, getLangNameFromVssId } from "../lib/youtube.ts";
import { formatDuration } from "../utils/duration.ts";
import { createQueryUtils } from "../utils/query-utils.ts";
import type { HeaderBackLink } from "./app-header.tsx";
import { CaptionRow } from "./caption-list.tsx";
import { ReviewCountsView } from "./review-counts.tsx";
import { TextSizeStepper } from "./settings-menu.tsx";
import { SyncIndicator } from "./sync-indicator.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";
import { useKeyboardShortcuts } from "./use-keyboard-shortcuts.ts";
import { useScrollOverflow } from "./use-scroll-overflow.ts";
import {
  useYouTubePlayer,
  type YouTubeEmbedPlayer,
} from "./youtube-player.tsx";

/** Caption rows shown on each side of the word's row */
const CONTEXT_ROWS = 10;

const RATINGS: {
  rating: Grade;
  label: string;
  /** The shortcut on a card's back, as in Anki */
  key: string;
  className: string;
}[] = [
  {
    rating: Rating.Again,
    label: "Again",
    key: "1",
    className: "text-destructive",
  },
  { rating: Rating.Hard, label: "Hard", key: "2", className: "" },
  { rating: Rating.Good, label: "Good", key: "3", className: "" },
  { rating: Rating.Easy, label: "Easy", key: "4", className: "text-accent" },
];

/**
 * Reviews a deck's queue one card at a time. The front shows the word, and the
 * back plays the word's caption line on repeat with the rows around it and the
 * bookmark's fields. Cards come from the source, while captions and bookmarks
 * come from the local session, which the header's sync status pulls when the
 * server's copy is newer.
 */
export function ReviewPage({
  source,
  storage,
  useSync,
  deckId,
  decksHref,
  videoListHref,
  viewerHref,
  renderHeader,
}: {
  source: ReviewSource;
  storage: CaptionStorage;
  useSync: UseSync;
  deckId: string;
  decksHref: string;
  /** Where a video's sync is settled when the review can't, as in a conflict */
  videoListHref: string;
  viewerHref: (youtubeId: string, time: number) => string;
  /**
   * The host app's header, given the page's parts for the shared header's
   * slots, so the web app and the extension each keep their own menu
   */
  renderHeader: (parts: {
    backLink: HeaderBackLink;
    status: React.ReactNode;
  }) => React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const queries = createQueryUtils(source);
  const queueQueryKey = queries.getQueue.key({ deckId });
  const queueQuery = useQuery({
    ...queries.getQueue.queryOptions({ deckId }),
    staleTime: Infinity,
    gcTime: 0,
  });
  const [undoableCardId, setUndoableCardId] = useState<string>();
  const [showBack, setShowBack] = useState(false);
  const { ref: playerElementRef, player } = useYouTubePlayer();
  const reviewMutation = useMutation({
    ...queries.reviewCard.mutationOptions(),
    onMutate: () => player?.pauseVideo(),
    onSuccess: (next, { id }) => {
      queryClient.setQueryData(queueQueryKey, next);
      setUndoableCardId(id);
      setShowBack(false);
    },
  });
  const undoMutation = useMutation({
    ...queries.undoReview.mutationOptions(),
    onMutate: () => player?.pauseVideo(),
    onSuccess: (next) => {
      queryClient.setQueryData(queueQueryKey, next);
      setUndoableCardId(undefined);
      setShowBack(false);
    },
  });
  const isPending = reviewMutation.isPending || undoMutation.isPending;
  const undo =
    undoableCardId && !isPending
      ? () => undoMutation.mutate({ id: undoableCardId })
      : undefined;
  useKeyboardShortcuts({ "Ctrl+Z": undo });
  const [textSize] = captionPanelPreferences.useValue("textSize");

  const queue = queueQuery.data;
  const card = queue?.card;

  // The card's video has its own sync status, which only the session knows
  function renderPageHeader(syncStatus?: React.ReactNode) {
    return renderHeader({
      backLink: { href: decksHref, title: "Review", label: "Back to decks" },
      status: queue && (
        <>
          {undoableCardId && (
            <button
              className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              title="Undo"
              disabled={!undo}
              onClick={undo}
            >
              <Undo2 className="size-4" />
            </button>
          )}
          {syncStatus}
          <ReviewCountsView
            counts={queue.counts}
            current={card && mapToReviewGroup(card.state)}
          />
        </>
      ),
    });
  }

  return (
    <div
      className="flex h-full flex-col"
      style={{ "--caption-text-size": `${textSize}px` } as React.CSSProperties}
    >
      {card?.youtubeId ? (
        <ReviewSession
          card={card}
          youtubeId={card.youtubeId}
          playerElementRef={playerElementRef}
          player={player}
          storage={storage}
          useSync={useSync}
          renderHeader={renderPageHeader}
          showBack={showBack}
          onShowBack={() => setShowBack(true)}
          isPending={isPending}
          onRate={(rating) => reviewMutation.mutate({ id: card.id, rating })}
          videoListHref={videoListHref}
          viewerHref={viewerHref}
        />
      ) : (
        <>
          {renderPageHeader()}
          {queueQuery.error ? (
            <ReviewMessage error>{String(queueQuery.error)}</ReviewMessage>
          ) : !queue ? (
            <ReviewMessage>Loading…</ReviewMessage>
          ) : card ? (
            // TODO: the card stays first in the queue with nothing to rate, so
            // it blocks the rest of the review until it's deleted or skipped.
            <ReviewMessage>
              This card's bookmark has been deleted.
            </ReviewMessage>
          ) : (
            <ReviewFinished decksHref={decksHref} />
          )}
        </>
      )}
    </div>
  );
}

function ReviewMessage({
  error,
  children,
}: {
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-1 items-center justify-center p-6 text-center text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}
    >
      {children}
    </div>
  );
}

function ReviewFinished({ decksHref }: { decksHref: string }) {
  return (
    <div
      data-testid="review-finished"
      className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center"
    >
      <CircleCheck className="size-10 text-accent" />
      <div className="text-lg font-semibold">
        You've finished this deck for now
      </div>
      <div className="text-sm text-muted-foreground">
        More cards come due later.
      </div>
      <Link
        to={decksHref}
        className="mt-3 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
      >
        Back to decks
      </Link>
    </div>
  );
}

/**
 * One player serves every card, so a card from another video loads into it
 * instead of starting a new embed.
 */
function ReviewSession({
  card,
  youtubeId,
  playerElementRef,
  player,
  storage,
  useSync,
  renderHeader,
  showBack,
  onShowBack,
  isPending,
  onRate,
  videoListHref,
  viewerHref,
}: {
  card: ReviewCard;
  youtubeId: string;
  playerElementRef: RefCallback<HTMLDivElement>;
  player?: YouTubeEmbedPlayer;
  storage: CaptionStorage;
  useSync: UseSync;
  renderHeader: (syncStatus: React.ReactNode) => React.ReactNode;
  showBack: boolean;
  onShowBack: () => void;
  isPending: boolean;
  onRate: (rating: Grade) => void;
  videoListHref: string;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  const runtime = useMemo(
    () => new CaptionPanelRuntime({ storage, youtubeId }),
    [storage, youtubeId],
  );
  const restoreQuery = useQuery({
    queryKey: ["review", "restore", youtubeId],
    queryFn: async () => {
      await runtime.restore();
      return true;
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const { restoring, session } = useSyncExternalStore(
    runtime.store.subscribe,
    runtime.store.get,
  );
  const bookmark = session?.bookmarks.find(
    (entry) => entry.id === card.bookmarkId,
  );
  const sync = useSync({ youtubeId });
  // Cueing loads only the video's thumbnail, and the reveal's play fetches it.
  // The cue starts at the card's line when its session is already loaded, as
  // after a reveal tapped before the player was ready: the browser may block
  // the play that follows outside the tap, and a later play starts from the cue.
  useEffect(() => {
    if (player) {
      player.cueVideoById({
        videoId: youtubeId,
        startSeconds: bookmark && session?.rows[bookmark.captionIndex].begin,
      });
      return runtime.attachPlayer(player);
    }
  }, [runtime, player]);

  return (
    <>
      {renderHeader(
        <SyncIndicator
          sync={sync}
          runtime={runtime}
          bookmarksPageTarget={{ type: "link", href: videoListHref }}
        />,
      )}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:gap-2 lg:p-2">
        {/* Off screen on the front, so the player stays loaded for the back */}
        <div
          className={
            showBack
              ? "flex-none lg:flex-1"
              : "pointer-events-none fixed top-0 -left-[200vw] w-80"
          }
        >
          <div className="relative pt-[56.2%]">
            <div
              className="absolute top-0 h-full w-full"
              ref={playerElementRef}
            />
          </div>
        </div>
        {restoreQuery.error ? (
          <ReviewMessage error>{String(restoreQuery.error)}</ReviewMessage>
        ) : restoring ? (
          <ReviewMessage>Loading…</ReviewMessage>
        ) : !session || !bookmark ? (
          <ReviewMissingBookmark
            sync={sync}
            runtime={runtime}
            videoListHref={videoListHref}
          />
        ) : (
          <ReviewCardView
            card={card}
            runtime={runtime}
            session={session}
            bookmark={bookmark}
            showBack={showBack}
            onShowBack={onShowBack}
            isPending={isPending}
            onRate={onRate}
            viewerHref={viewerHref}
          />
        )}
      </div>
    </>
  );
}

/**
 * The way past a card whose bookmark isn't in this device's copy of its video
 * depends on which copy changed since the last sync.
 */
function ReviewMissingBookmark({
  sync,
  runtime,
  videoListHref,
}: {
  sync: SyncStatus;
  runtime: CaptionPanelRuntime;
  videoListHref: string;
}) {
  const videoListLink = (
    <Link to={videoListHref} className="text-accent underline">
      the video list
    </Link>
  );

  switch (sync.state) {
    case "checking": {
      return <ReviewMessage>Loading…</ReviewMessage>;
    }
    case "pull":
    case "syncing": {
      return (
        <ReviewMessage>
          <div className="flex flex-col items-center gap-3">
            <p>This card's bookmark isn't on this device yet.</p>
            <button
              type="button"
              className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
              disabled={sync.state === "syncing"}
              onClick={() => sync.onPull(runtime)}
            >
              {sync.state === "syncing" ? "Downloading…" : "Download"}
            </button>
            {sync.error && (
              <p className="text-xs text-destructive" data-testid="sync-error">
                {sync.error}
              </p>
            )}
          </div>
        </ReviewMessage>
      );
    }
    case "conflict": {
      return (
        <ReviewMessage>
          <span>
            This card's bookmark isn't on this device, and both this device's
            copy of its video and the server's have changed. Choose which copy
            to keep from {videoListLink}.
          </span>
        </ReviewMessage>
      );
    }
    case "push":
    case "empty": {
      return (
        <ReviewMessage>
          <span>
            This card's bookmark isn't in this device's copy of its video, which
            has edits that aren't uploaded yet. Upload them from {videoListLink}
            .
          </span>
        </ReviewMessage>
      );
    }
    default: {
      return (
        <ReviewMessage>
          <span>
            This card's bookmark isn't on this device. Pull its video from{" "}
            {videoListLink} to review it.
          </span>
        </ReviewMessage>
      );
    }
  }
}

/** The front or back of a card whose bookmark is on this device */
function ReviewCardView({
  card,
  runtime,
  session,
  bookmark,
  showBack,
  onShowBack,
  isPending,
  onRate,
  viewerHref,
}: {
  card: ReviewCard;
  runtime: CaptionPanelRuntime;
  session: CaptionSession;
  bookmark: ExtensionBookmark;
  showBack: boolean;
  onShowBack: () => void;
  isPending: boolean;
  onRate: (rating: Grade) => void;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  // Mobile browsers play with sound only from a tap, so the reveal plays the
  // line from its handler. A card rated Again comes back with its row still
  // repeating, which plays again rather than toggling off.
  function onShowAnswer() {
    onShowBack();
    runtime.repeatRow(bookmark.captionIndex);
  }

  useKeyboardShortcuts(
    showBack
      ? {
          k: () => runtime.togglePlay(),
          ...Object.fromEntries(
            RATINGS.map(({ rating, key }) => [
              key,
              isPending ? undefined : () => onRate(rating),
            ]),
          ),
          // Enter rates Good, the usual answer, with a key that is hard to miss
          Enter: isPending ? undefined : () => onRate(Rating.Good),
        }
      : { Enter: isPending ? undefined : onShowAnswer },
  );

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col ${showBack ? "lg:w-100 lg:flex-none lg:rounded lg:border" : ""}`}
    >
      {showBack && (
        <div className="flex flex-none items-center gap-1 border-y lg:border-t-0">
          <span className="flex-1 px-2 py-1 text-sm text-muted-foreground lg:py-1.5">
            {getLangNameFromVssId(session.vssId1)} ·{" "}
            {getLangNameFromVssId(session.vssId2)}
          </span>
          <ReviewMenu />
        </div>
      )}
      {showBack ? (
        <ReviewBack
          key={card.id}
          runtime={runtime}
          session={session}
          bookmark={bookmark}
          viewerHref={viewerHref}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-4">
          <div
            className="text-center text-[34px] leading-tight font-medium"
            lang={getLangCodeFromVssId(
              bookmark.side === 1 ? session.vssId2 : session.vssId1,
            )}
          >
            {bookmark.text}
          </div>
        </div>
      )}
      <div className="flex-none border-t border-border">
        {showBack ? (
          <RatingBar
            intervals={card.intervals}
            disabled={isPending}
            onRate={onRate}
          />
        ) : (
          <button
            className="h-12 w-full font-medium hover:bg-muted active:bg-muted disabled:opacity-50"
            disabled={isPending}
            onClick={onShowAnswer}
          >
            Show answer
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The watch page's menu without the items for a video, which a review doesn't
 * edit. Text size is the watch page's setting, so both pages share it.
 */
function ReviewMenu() {
  const [textSize, setTextSize] = captionPanelPreferences.useValue("textSize");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="mr-1 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
        title="Settings"
      >
        <EllipsisVertical className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <TextSizeStepper textSize={textSize} onSetTextSize={setTextSize} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Flush, so each button keeps its full height without padding around it,
 * on a bar tapped many times a session.
 */
function RatingBar({
  intervals,
  disabled,
  onRate,
}: {
  intervals: RatingIntervals;
  disabled: boolean;
  onRate: (rating: Grade) => void;
}) {
  return (
    <div
      data-testid="rating-bar"
      className="grid grid-cols-4 divide-x divide-border"
    >
      {RATINGS.map((entry) => (
        <button
          key={entry.rating}
          className={`h-12 leading-tight font-medium hover:bg-muted active:bg-muted disabled:opacity-50 ${entry.className}`}
          disabled={disabled}
          onClick={() => onRate(entry.rating)}
        >
          {entry.label}{" "}
          <span className="block text-xs font-normal text-muted-foreground">
            {formatDuration(intervals[entry.rating])}
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * The caption rows above and the bookmark below share the space under the
 * player. The bookmark takes up to 40% of it, or less when shorter, and its
 * button grows it to its full height, which shrinks the rows.
 */
function ReviewBack({
  runtime,
  session,
  bookmark,
  viewerHref,
}: {
  runtime: CaptionPanelRuntime;
  session: CaptionSession;
  bookmark: ExtensionBookmark;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      style={{ containerType: "size" }}
    >
      <ReviewCaptionRows
        runtime={runtime}
        session={session}
        bookmark={bookmark}
        viewerHref={viewerHref}
      />
      <ReviewBookmark bookmark={bookmark} />
    </div>
  );
}

function ReviewCaptionRows({
  runtime,
  session,
  bookmark,
  viewerHref,
}: {
  runtime: CaptionPanelRuntime;
  session: CaptionSession;
  bookmark: ExtensionBookmark;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  const { currentIndex, isPlaying, repeatIndex } = useSyncExternalStore(
    runtime.playbackStore.subscribe,
    runtime.playbackStore.get,
  );
  const { bookmarksByIndex, bookmarkNumberById } = indexBookmarks(
    session.bookmarks,
  );
  const languages: [string, string] = [
    getLangCodeFromVssId(session.vssId1),
    getLangCodeFromVssId(session.vssId2),
  ];
  const { youtubeId } = session.video;
  const indices = session.rows
    .map((_, index) => index)
    .filter((index) => Math.abs(index - bookmark.captionIndex) <= CONTEXT_ROWS);

  const scrollRef = useCallback(
    (element: HTMLDivElement | null) => {
      element
        ?.querySelector(`[data-index="${bookmark.captionIndex}"]`)
        ?.scrollIntoView({ block: "center" });
    },
    [bookmark.captionIndex],
  );

  return (
    <div ref={scrollRef} className="min-h-0 flex-[1_1_0] overflow-y-auto">
      <div className="flex flex-col gap-1.5 p-1.5">
        {indices.map((index) => (
          <CaptionRow
            key={index}
            row={session.rows[index]}
            languages={languages}
            index={index}
            isCurrent={index === currentIndex}
            isPlaying={index === currentIndex && isPlaying}
            isRepeating={index === repeatIndex}
            bookmarks={bookmarksByIndex.get(index)}
            bookmarkNumberById={bookmarkNumberById}
            className={
              index === bookmark.captionIndex ? "bg-accent/15" : undefined
            }
            headerAction={
              index === bookmark.captionIndex && (
                <Link
                  to={viewerHref(youtubeId, session.rows[index].begin)}
                  title="Open in viewer"
                  className="-my-0.5 mr-1.5 ml-auto rounded p-0.5 hover:bg-border hover:text-foreground"
                  onClick={(event) => event.stopPropagation()}
                >
                  <ExternalLink className="size-3.5" />
                </Link>
              )
            }
            onClick={(rowIndex) => runtime.playOrToggleRow(rowIndex)}
            onToggleRepeat={(rowIndex) => runtime.toggleRepeat(rowIndex)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The word is on the front and highlighted in its row, so the fields start at
 * the translation. Its muted panel and medium-weight translation let the eye
 * find where it starts below the bordered caption rows. Without scrollbars on
 * a phone, a fade at the bottom shows there's more to scroll.
 */
function ReviewBookmark({ bookmark }: { bookmark: ExtensionBookmark }) {
  const [expanded, setExpanded] = useState(false);
  const overflow = useScrollOverflow();

  return (
    <div
      ref={overflow.ref}
      className={`relative overflow-y-auto border-t border-border bg-muted px-3 pt-2 pb-2 text-(length:--caption-text-size) leading-(--text-sm--line-height) ${expanded ? "min-h-0 flex-[0_1_auto]" : "flex-none"}`}
      style={expanded ? undefined : { maxHeight: "max(56px, 40cqh)" }}
    >
      {(overflow.isCut || expanded) && (
        <button
          className="float-right -mt-1 -mr-2 ml-1 rounded p-1 text-muted-foreground hover:bg-border hover:text-foreground"
          title={expanded ? "Collapse" : "Expand"}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronUp className="size-4" />
          )}
        </button>
      )}
      <div className="font-medium">{bookmark.translation}</div>
      {bookmark.etymology && (
        <div className="text-muted-foreground">{bookmark.etymology}</div>
      )}
      {bookmark.notes && (
        <div className="mt-1 text-muted-foreground">{bookmark.notes}</div>
      )}
      {!overflow.isAtEnd && (
        <div className="pointer-events-none sticky -bottom-2 -mt-4 -mb-2 h-6 bg-linear-to-t from-muted" />
      )}
    </div>
  );
}
