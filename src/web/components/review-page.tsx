import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  ExternalLink,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, useNavigate } from "react-router";
import { type Grade, Rating } from "ts-fsrs";
import { CaptionRow } from "../../components/caption-list.tsx";
import { useYouTubePlayer } from "../../components/youtube-player.tsx";
import { captionPanelPreferences } from "../../lib/caption-panel-preferences.ts";
import {
  type CaptionSession,
  CaptionPanelRuntime,
} from "../../lib/caption-panel-runtime.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import {
  type ExtensionBookmark,
  indexBookmarks,
} from "../../lib/extension-bookmarks.ts";
import {
  getCountKey,
  type QueueCard,
  type QueueResponse,
  type ReviewSource,
} from "../../lib/review-source.ts";
import { getLangCodeFromVssId } from "../../lib/youtube.ts";
import { AppHeader } from "./app-header.tsx";
import { ReviewCountsView } from "./review-counts.tsx";

/** Caption rows shown on each side of the word's row */
const CONTEXT_ROWS = 3;

const RATINGS: { rating: Grade; label: string; className: string }[] = [
  { rating: Rating.Again, label: "Again", className: "text-destructive" },
  { rating: Rating.Hard, label: "Hard", className: "" },
  { rating: Rating.Good, label: "Good", className: "" },
  { rating: Rating.Easy, label: "Easy", className: "text-accent" },
];

/**
 * Reviews a deck's queue one card at a time. The front shows the word, and the
 * back plays the word's caption line on repeat with the rows around it and the
 * bookmark's fields. Cards come from the source, while captions and bookmarks
 * come from the local session.
 */
export function ReviewPage({
  source,
  storage,
  authenticated,
  homeHref,
  deckId,
  decksHref,
  viewerHref,
}: {
  source: ReviewSource;
  storage: CaptionStorage;
  authenticated: boolean;
  homeHref: string;
  deckId: string;
  decksHref: string;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  const queueQuery = useQuery({
    queryKey: ["review", "queue", deckId],
    queryFn: () => source.getQueue({ deckId }),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const decksQuery = useQuery({
    queryKey: ["review", "decks"],
    queryFn: () => source.listDecks(),
  });
  const [reviewed, setReviewed] = useState<QueueResponse>();
  const reviewMutation = useMutation({
    mutationFn: (input: { id: string; rating: Grade }) =>
      source.reviewCard(input),
    onSuccess: setReviewed,
  });
  const [textSize] = captionPanelPreferences.useValue("textSize");

  const response = reviewed ?? queueQuery.data;
  const card = response?.card;
  const deckName =
    decksQuery.data?.items.find((deck) => deck.id === deckId)?.name ?? "Decks";

  return (
    <div
      className="flex h-full flex-col"
      style={{ "--caption-text-size": `${textSize}px` } as React.CSSProperties}
    >
      <AppHeader
        homeHref={homeHref}
        decksHref={decksHref}
        storage={storage}
        authenticated={authenticated}
        breadcrumb={
          <Link
            to={decksHref}
            className="truncate text-muted-foreground hover:text-foreground"
          >
            {deckName}
          </Link>
        }
      >
        {response && (
          <ReviewCountsView
            counts={response.counts}
            current={card && getCountKey(card.state)}
          />
        )}
      </AppHeader>
      {queueQuery.error ? (
        <ReviewMessage error>{String(queueQuery.error)}</ReviewMessage>
      ) : !response ? (
        <ReviewMessage>Loading…</ReviewMessage>
      ) : card?.youtubeId ? (
        <ReviewSession
          card={card}
          youtubeId={card.youtubeId}
          storage={storage}
          isRating={reviewMutation.isPending}
          onRate={(rating) => reviewMutation.mutate({ id: card.id, rating })}
          viewerHref={viewerHref}
        />
      ) : card ? (
        <>
          <ReviewMessage>This card's bookmark has been deleted.</ReviewMessage>
          <div className="flex-none border-t border-border">
            <RatingBar
              disabled={reviewMutation.isPending}
              onRate={(rating) =>
                reviewMutation.mutate({ id: card.id, rating })
              }
            />
          </div>
        </>
      ) : (
        <ReviewFinished decksHref={decksHref} />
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
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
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
  storage,
  isRating,
  onRate,
  viewerHref,
}: {
  card: QueueCard;
  youtubeId: string;
  storage: CaptionStorage;
  isRating: boolean;
  onRate: (rating: Grade) => void;
  viewerHref: (youtubeId: string, time: number) => string;
}) {
  const { ref: playerElementRef, player } = useYouTubePlayer(youtubeId);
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
  const { session } = useSyncExternalStore(
    runtime.store.subscribe,
    runtime.store.get,
  );
  const bookmark = session?.bookmarks.find(
    (entry) => entry.id === card.bookmarkId,
  );
  // By identity rather than id, because a card rated Again comes back with the
  // same id and starts again from its front.
  const [revealedCard, setRevealedCard] = useState<QueueCard>();
  const showBack = revealedCard === card;

  useEffect(() => {
    if (player) {
      return runtime.attachPlayer(player);
    }
  }, [runtime, player]);

  // Each card cues its video at the word's line, so revealing the back only
  // has to play it, inside the tap that mobile browsers require for playback.
  useEffect(() => {
    if (!player || !session || !bookmark) {
      return;
    }
    player.cueVideoById({
      videoId: youtubeId,
      startSeconds: session.rows[bookmark.captionIndex].begin,
    });
    runtime.playbackStore.update({
      currentIndex: bookmark.captionIndex,
      repeatIndex: undefined,
    });
  }, [player, card, bookmark?.id]);

  function onShowAnswer() {
    setRevealedCard(card);
    if (bookmark) {
      runtime.toggleRepeat(bookmark.captionIndex);
    }
  }

  function onRateCard(rating: Grade) {
    player?.pauseVideo();
    onRate(rating);
  }

  const language = session
    ? getLangCodeFromVssId(
        bookmark?.side === 1 ? session.vssId2 : session.vssId1,
      )
    : undefined;

  return (
    <>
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
        ) : !restoreQuery.data ? (
          <ReviewMessage>Loading…</ReviewMessage>
        ) : !session || !bookmark ? (
          <ReviewMessage>
            This card's bookmark isn't on this device. Pull its video from the
            video list to review it.
          </ReviewMessage>
        ) : showBack ? (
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
              lang={language}
            >
              {bookmark.text}
            </div>
          </div>
        )}
      </div>
      <div className="flex-none border-t border-border">
        {showBack || (restoreQuery.data && !bookmark) ? (
          <RatingBar disabled={isRating} onRate={onRateCard} />
        ) : (
          // The same flush 40px bar as the ratings, so revealing the back
          // doesn't move the bar under the thumb
          <button
            className="h-10 w-full font-medium hover:bg-muted active:bg-muted disabled:opacity-50"
            disabled={!bookmark || isRating}
            onClick={onShowAnswer}
          >
            Show answer
          </button>
        )}
      </div>
    </>
  );
}

/**
 * Flush, so each button keeps its full height without padding around it,
 * on a bar tapped many times a session.
 */
function RatingBar({
  disabled,
  onRate,
}: {
  disabled: boolean;
  onRate: (rating: Grade) => void;
}) {
  return (
    <div className="grid grid-cols-4 divide-x divide-border">
      {RATINGS.map((entry) => (
        <button
          key={entry.rating}
          className={`h-10 font-medium hover:bg-muted active:bg-muted disabled:opacity-50 ${entry.className}`}
          disabled={disabled}
          onClick={() => onRate(entry.rating)}
        >
          {entry.label}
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
      className="flex min-h-0 flex-1 flex-col lg:w-100 lg:flex-none lg:rounded lg:border"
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
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    scrollRef.current
      ?.querySelector(`[data-index="${bookmark.captionIndex}"]`)
      ?.scrollIntoView({ block: "center" });
  }, []);

  function goToBookmark(bookmarkId: string) {
    const target = session.bookmarks.find((entry) => entry.id === bookmarkId);
    if (target) {
      navigate(viewerHref(youtubeId, target.timestamp));
    }
  }

  return (
    <div
      ref={scrollRef}
      className="min-h-0 flex-[1_1_0] overflow-y-auto border-t lg:border-t-0"
    >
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
            headerAction={
              index === currentIndex && (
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
            onGoToBookmark={goToBookmark}
            onDeleteBookmark={(bookmarkId) =>
              runtime.deleteBookmark(bookmarkId)
            }
            onPopoverOpenChange={() => {}}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The word is on the front and highlighted in its row, so the fields start at
 * the translation. Without scrollbars on a phone, a fade at the bottom shows
 * there's more to scroll.
 */
function ReviewBookmark({ bookmark }: { bookmark: ExtensionBookmark }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState({ isCut: false, isAtEnd: true });

  function measure() {
    const element = scrollRef.current;
    if (element) {
      setOverflow({
        isCut: element.scrollHeight > element.clientHeight + 1,
        isAtEnd:
          element.scrollTop + element.clientHeight >= element.scrollHeight - 1,
      });
    }
  }

  // Follows whether the fields are cut off as the space around them changes,
  // which decides the expand button and the fade.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <div
      ref={scrollRef}
      className={`relative overflow-y-auto border-t border-border px-3 pt-2 pb-2 text-(length:--caption-text-size) leading-(--text-sm--line-height) ${expanded ? "min-h-0 flex-[0_1_auto]" : "flex-none"}`}
      style={expanded ? undefined : { maxHeight: "max(56px, 40cqh)" }}
      onScroll={measure}
    >
      {(overflow.isCut || expanded) && (
        <button
          className="float-right -mt-1 -mr-2 ml-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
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
      <div>{bookmark.translation}</div>
      {bookmark.etymology && (
        <div className="text-muted-foreground">{bookmark.etymology}</div>
      )}
      {bookmark.notes && (
        <div className="mt-1 text-muted-foreground">{bookmark.notes}</div>
      )}
      {!overflow.isAtEnd && (
        <div className="pointer-events-none sticky -bottom-2 -mb-2 h-6 bg-linear-to-t from-background" />
      )}
    </div>
  );
}
