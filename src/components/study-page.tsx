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
  useRef,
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
import {
  type CaptionSessionBookmark,
  indexBookmarks,
} from "../lib/caption-session-bookmarks.ts";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import {
  formatBookmarkReference,
  formatWebVideoUrl,
} from "../lib/reference-link.ts";
import { ReviewTimer } from "../lib/review-timer.ts";
import {
  type UpcomingLearning,
  mapToCardStageType,
  type StudyCard,
  type RatingIntervals,
  type StudySource,
} from "../lib/scheduling.ts";
import type { SyncStatus, UseSync } from "../lib/sync.ts";
import { getLangCodeFromVssId, getLangNameFromVssId } from "../lib/youtube.ts";
import { formatDuration, formatTimeUntil } from "../utils/duration.ts";
import { createQueryUtils } from "../utils/query-utils.ts";
import type { HeaderBackLink } from "./app-header.tsx";
import { CaptionRow } from "./caption-list.tsx";
import { CopyButton } from "./copy-button.tsx";
import { TextSizeStepper } from "./settings-menu.tsx";
import { StudyCountsView } from "./study-counts.tsx";
import { SyncIndicator } from "./sync-indicator.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";
import { useCaptionSelection } from "./use-bookmark-selection.ts";
import { useKeyboardShortcuts } from "./use-keyboard-shortcuts.ts";
import { useScrollOverflow } from "./use-scroll-overflow.ts";
import {
  useYouTubePlayer,
  type YouTubeEmbedPlayer,
} from "./youtube-player.tsx";

/** Caption rows shown on each side of the word's row */
const CONTEXT_ROWS = 10;

/** A rating with the time the card's front and back were shown */
interface TimedRating {
  rating: Grade;
  frontMs: number;
  backMs: number;
}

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
 * Studies a deck's queue one card at a time. The front shows the word, and the
 * back plays the word's caption line on repeat with the rows around it and the
 * bookmark's fields. Cards come from the source, while captions and bookmarks
 * come from the local session, which the card pulls when the server's copy is
 * newer.
 */
export function StudyPage({
  source,
  storage,
  useSync,
  deckId,
  decksHref,
  videoListHref,
  viewerHref,
  renderHeader,
}: {
  source: StudySource;
  storage: CaptionStorage;
  useSync: UseSync;
  deckId: string;
  decksHref: string;
  /** Where a video's sync is settled when the study page can't, as in a conflict */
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
  const queueQueryKey = queries.getStudyQueue.key({ deckId });
  const queueQuery = useQuery({
    ...queries.getStudyQueue.queryOptions({ deckId }),
    staleTime: Infinity,
    gcTime: 0,
  });
  const [undoableCardId, setUndoableCardId] = useState<string>();
  const [showBack, setShowBack] = useState(false);
  // Counts the cards shown, so a card that comes straight back after Again
  // shows as a new card view
  const [cardViewCount, setCardViewCount] = useState(0);
  const { ref: playerElementRef, player } = useYouTubePlayer();
  const rateMutation = useMutation({
    ...queries.rateCard.mutationOptions(),
    onMutate: () => player?.pauseVideo(),
    onSuccess: (next, { id }) => {
      queryClient.setQueryData(queueQueryKey, next);
      setUndoableCardId(id);
      setShowBack(false);
      setCardViewCount((count) => count + 1);
    },
  });
  const undoMutation = useMutation({
    ...queries.undoRating.mutationOptions(),
    onMutate: () => player?.pauseVideo(),
    onSuccess: (next) => {
      queryClient.setQueryData(queueQueryKey, next);
      setUndoableCardId(undefined);
      setShowBack(false);
      setCardViewCount((count) => count + 1);
    },
  });
  const isPending = rateMutation.isPending || undoMutation.isPending;
  const undo =
    undoableCardId && !isPending
      ? () => undoMutation.mutate({ id: undoableCardId })
      : undefined;
  useKeyboardShortcuts({ "Ctrl+Z": undo });
  const [textSize] = captionPanelPreferences.useValue("textSize");

  const queue = queueQuery.data;
  const card = queue?.card;

  return (
    <div
      className="flex h-full flex-col"
      style={{ "--caption-text-size": `${textSize}px` } as React.CSSProperties}
    >
      {renderHeader({
        backLink: { href: decksHref, title: "Study", label: "Back to decks" },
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
            <StudyCountsView
              counts={queue.counts}
              current={card && mapToCardStageType(card.state)}
            />
          </>
        ),
      })}
      {queueQuery.error ? (
        <StudyMessage error>{String(queueQuery.error)}</StudyMessage>
      ) : !queue ? (
        <StudyMessage>Loading…</StudyMessage>
      ) : card ? (
        <StudySession
          card={card}
          playerElementRef={playerElementRef}
          player={player}
          storage={storage}
          useSync={useSync}
          cardViewCount={cardViewCount}
          showBack={showBack}
          onShowBack={() => setShowBack(true)}
          isPending={isPending}
          onRate={(review) => rateMutation.mutate({ id: card.id, ...review })}
          videoListHref={videoListHref}
          viewerHref={viewerHref}
        />
      ) : (
        <StudyFinished
          decksHref={decksHref}
          upcomingLearning={queue.upcomingLearning}
        />
      )}
    </div>
  );
}

function StudyMessage({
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

function StudyFinished({
  decksHref,
  upcomingLearning,
}: {
  decksHref: string;
  upcomingLearning?: UpcomingLearning;
}) {
  const nextCardIn =
    upcomingLearning &&
    formatTimeUntil(Date.parse(upcomingLearning.nextReadyAt) - Date.now());

  return (
    <div
      data-testid="study-finished"
      className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center"
    >
      <CircleCheck className="size-10 text-accent" />
      <div className="text-lg font-semibold">
        You've finished this deck for now
      </div>
      <div className="text-sm text-muted-foreground">
        {!upcomingLearning
          ? "More cards come due later."
          : upcomingLearning.count === 1
            ? `1 learning card comes back ${nextCardIn}.`
            : `${upcomingLearning.count} learning cards come back later today, the next ${nextCardIn}.`}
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
function StudySession({
  card,
  playerElementRef,
  player,
  storage,
  useSync,
  cardViewCount,
  showBack,
  onShowBack,
  isPending,
  onRate,
  videoListHref,
  viewerHref,
}: {
  card: StudyCard;
  playerElementRef: RefCallback<HTMLDivElement>;
  player?: YouTubeEmbedPlayer;
  storage: CaptionStorage;
  useSync: UseSync;
  cardViewCount: number;
  showBack: boolean;
  onShowBack: () => void;
  isPending: boolean;
  onRate: (review: TimedRating) => void;
  videoListHref: string;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  const { youtubeId } = card;
  const runtime = useMemo(
    () => new CaptionPanelRuntime({ storage, youtubeId }),
    [storage, youtubeId],
  );
  const restoreQuery = useQuery({
    queryKey: ["study", "restore", youtubeId],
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
        <StudyMessage error>{String(restoreQuery.error)}</StudyMessage>
      ) : restoring ? (
        <StudyMessage>Loading…</StudyMessage>
      ) : !session || !bookmark ? (
        <StudyMissingBookmark
          sync={sync}
          runtime={runtime}
          videoListHref={videoListHref}
        />
      ) : (
        <StudyCardView
          key={cardViewCount}
          card={card}
          runtime={runtime}
          sync={sync}
          session={session}
          bookmark={bookmark}
          showBack={showBack}
          onShowBack={onShowBack}
          isPending={isPending}
          onRate={onRate}
          videoListHref={videoListHref}
          viewerHref={viewerHref}
        />
      )}
    </div>
  );
}

/**
 * A card whose bookmark isn't in this device's copy of its video. The study
 * page only downloads, and the video list settles every other sync state.
 */
function StudyMissingBookmark({
  sync,
  runtime,
  videoListHref,
}: {
  sync: SyncStatus;
  runtime: CaptionPanelRuntime;
  videoListHref: string;
}) {
  switch (sync.state) {
    case "checking": {
      return <StudyMessage>Loading…</StudyMessage>;
    }
    case "pull":
    case "syncing": {
      return (
        <StudyMessage>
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
        </StudyMessage>
      );
    }
    default: {
      return (
        <StudyMessage>
          <span>
            This card's bookmark isn't on this device. Open{" "}
            <Link to={videoListHref} className="text-accent underline">
              the video list
            </Link>{" "}
            to sync it.
          </span>
        </StudyMessage>
      );
    }
  }
}

/** The front or back of a card whose bookmark is on this device */
function StudyCardView({
  card,
  runtime,
  sync,
  session,
  bookmark,
  showBack,
  onShowBack,
  isPending,
  onRate,
  videoListHref,
  viewerHref,
}: {
  card: StudyCard;
  runtime: CaptionPanelRuntime;
  sync: SyncStatus;
  session: CaptionSession;
  bookmark: CaptionSessionBookmark;
  showBack: boolean;
  onShowBack: () => void;
  isPending: boolean;
  onRate: (review: TimedRating) => void;
  videoListHref: string;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  // Mounted once per card shown, so the front is timed from here
  const [reviewTimer] = useState(() => new ReviewTimer());
  useEffect(() => reviewTimer.attach(), [reviewTimer]);

  function rate(rating: Grade) {
    onRate({ rating, ...reviewTimer.getTimes() });
  }

  // Mobile browsers play with sound only from a tap, so the reveal plays the
  // line from its handler. A card rated Again comes back with its row still
  // repeating, which plays again rather than toggling off.
  function onShowAnswer() {
    reviewTimer.flip();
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
              isPending ? undefined : () => rate(rating),
            ]),
          ),
          // Enter rates Good, the usual answer, with a key that is hard to miss
          Enter: isPending ? undefined : () => rate(Rating.Good),
        }
      : { Enter: isPending ? undefined : onShowAnswer },
  );

  const syncIndicator = (
    <SyncIndicator
      sync={sync}
      runtime={runtime}
      videoListPageTarget={{ type: "link", href: videoListHref }}
    />
  );
  const syncError = sync.error && (
    <p className="text-xs text-destructive" data-testid="sync-error">
      {sync.error}
    </p>
  );

  return (
    <div
      className={`relative flex min-h-0 flex-1 flex-col ${showBack ? "lg:w-100 lg:flex-none lg:rounded lg:border" : ""}`}
    >
      {showBack ? (
        <div className="flex-none border-y lg:border-t-0">
          <div className="flex items-center gap-1">
            <span className="flex-1 px-2 py-1 text-sm text-muted-foreground lg:py-1.5">
              {getLangNameFromVssId(session.vssId1)} ·{" "}
              {getLangNameFromVssId(session.vssId2)}
            </span>
            {syncIndicator}
            <StudyMenu />
          </div>
          {syncError && <div className="px-2 pb-1">{syncError}</div>}
        </div>
      ) : (
        // Floating, so the front keeps its word centered
        <div className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1">
          {syncIndicator}
          {syncError}
        </div>
      )}
      {showBack ? (
        <StudyBack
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
            onRate={rate}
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
 * The watch page's menu without the items for a video, which the study page
 * doesn't edit. Text size is the watch page's setting, so both pages share it.
 */
function StudyMenu() {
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

function StudyBack({
  runtime,
  session,
  bookmark,
  viewerHref,
}: {
  runtime: CaptionPanelRuntime;
  session: CaptionSession;
  bookmark: CaptionSessionBookmark;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  const { youtubeId } = session.video;
  function getReferenceUrl(time: number) {
    return formatWebVideoUrl({
      origin: window.location.origin,
      youtubeId,
      time,
    });
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      // StudyBookmark caps its collapsed height in cqh of this box.
      style={{ containerType: "size" }}
    >
      <StudyCaptionRows
        runtime={runtime}
        session={session}
        bookmark={bookmark}
        viewerHref={viewerHref}
        getReferenceUrl={getReferenceUrl}
      />
      <StudyBookmark
        bookmark={bookmark}
        captionText={
          (bookmark.side === 0
            ? session.rows[bookmark.captionIndex]?.text1
            : session.rows[bookmark.captionIndex]?.text2) ?? ""
        }
        getReferenceUrl={getReferenceUrl}
      />
    </div>
  );
}

function StudyCaptionRows({
  runtime,
  session,
  bookmark,
  viewerHref,
  getReferenceUrl,
}: {
  runtime: CaptionPanelRuntime;
  session: CaptionSession;
  bookmark: CaptionSessionBookmark;
  viewerHref: (youtubeId: string, time: number) => string;
  getReferenceUrl: (time: number) => string;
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

  const containerRef = useRef<HTMLDivElement>(null);
  const { selection } = useCaptionSelection(containerRef);

  const scrollRef = useCallback(
    (element: HTMLDivElement | null) => {
      containerRef.current = element;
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
            selection={
              selection?.captionIndex === index ? selection : undefined
            }
            getReferenceUrl={getReferenceUrl}
            className={
              index === bookmark.captionIndex ? "bg-accent/15" : undefined
            }
            headerAction={
              index === bookmark.captionIndex && (
                <Link
                  to={viewerHref(youtubeId, session.rows[index].begin)}
                  title="Open in viewer"
                  className="-my-0.5 rounded p-0.5 hover:bg-border hover:text-foreground"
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
function StudyBookmark({
  bookmark,
  captionText,
  getReferenceUrl,
}: {
  bookmark: CaptionSessionBookmark;
  captionText: string;
  getReferenceUrl: (time: number) => string;
}) {
  const [expanded, setExpanded] = useState(false);
  const overflow = useScrollOverflow();

  return (
    <div
      ref={overflow.ref}
      data-testid="study-bookmark"
      className={`relative overflow-y-auto border-t border-border bg-muted px-3 pt-2 pb-2 text-(length:--caption-text-size) leading-(--text-sm--line-height) ${expanded ? "min-h-0 flex-[0_1_auto]" : "flex-none"}`}
      style={expanded ? undefined : { maxHeight: "max(56px, 33cqh)" }}
    >
      <div className="float-right -mt-1 -mr-2 ml-1 flex items-center gap-0.5">
        <CopyButton
          title="Copy reference"
          className="p-1"
          getText={() =>
            formatBookmarkReference({
              url: getReferenceUrl(bookmark.timestamp),
              text: bookmark.text,
              context: captionText || bookmark.context,
            })
          }
        />
        {(overflow.isCut || expanded) && (
          <button
            className="rounded p-1 text-muted-foreground hover:bg-border hover:text-foreground"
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
      </div>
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
