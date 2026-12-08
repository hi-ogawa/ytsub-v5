import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { DeckPage } from "../../components/deck-page.tsx";
import { DecksPage } from "../../components/decks-page.tsx";
import { StatsPage } from "../../components/stats-page.tsx";
import { StudyPage } from "../../components/study-page.tsx";
import type { VideoListSync } from "../../components/use-video-list-sync.ts";
import { VideoList } from "../../components/video-list.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import type { SyncStatus } from "../../lib/sync.ts";
import { mountYouTubePlayer } from "../../lib/youtube-iframe-api.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";
import { getStartTime, VideoViewer } from "../routes/video-viewer.tsx";
import {
  createPreviewListEntries,
  createPreviewStorage,
  PREVIEW_SERVER_ONLY_VIDEO_ID,
  PREVIEW_VIDEO_IDS,
} from "./preview-fixtures.ts";
import { createPreviewStudySource } from "./preview-study-source.ts";

// The list, watch, deck, stats, and study pages with fixture data, fake sync, and
// fake decks, for looking at the UI without logging in. Edits last until the
// page reloads. Keep tests off this page, so they run against what users run.

export async function loader() {
  const storage = await createPreviewStorage();
  const studySource = await createPreviewStudySource({
    storage,
    youtubeIds: PREVIEW_VIDEO_IDS,
    serverOnlyYoutubeId: PREVIEW_SERVER_ONLY_VIDEO_ID,
  });
  return { storage, studySource };
}

/** Each page is a search param, and rerunning the loader for it would drop edits */
export function shouldRevalidate() {
  return false;
}

const PAGES = ["list", "watch", "decks", "deck", "stats", "study"] as const;

export function Component() {
  const [searchParams] = useSearchParams();
  const page =
    PAGES.find((entry) => entry === searchParams.get("page")) ?? "list";
  const { storage, studySource } = useLoaderData() as Awaited<
    ReturnType<typeof loader>
  >;

  function getPageHref(params: Record<string, string>) {
    return `/_preview?${new URLSearchParams(params)}`;
  }

  function getStudyHref(deckId: string) {
    return getPageHref({ page: "study", deck: deckId });
  }

  function getWatchHref(youtubeId: string, time?: number) {
    return getPageHref({
      page: "watch",
      video: youtubeId,
      ...(time === undefined ? {} : { t: String(Math.floor(time)) }),
    });
  }

  const deckId = searchParams.get("deck") ?? "default";

  if (page === "study") {
    return (
      <div className="h-dvh">
        <StudyPage
          source={studySource}
          storage={storage}
          mountPlayer={mountYouTubePlayer}
          deckId={deckId}
          decksHref={getPageHref({ page: "decks" })}
          videoListHref={getPageHref({ page: "list" })}
          useSync={({ youtubeId }) => createPreviewSync(youtubeId)}
          viewerHref={getWatchHref}
          renderHeader={(parts) => (
            <WebAppHeader
              decksHref={getPageHref({ page: "decks" })}
              authenticated={false}
              badge="preview"
              {...parts}
            />
          )}
        />
      </div>
    );
  }

  if (page === "stats") {
    return (
      <div className="flex h-dvh flex-col">
        <StatsPage
          source={studySource}
          deckId={deckId}
          decksHref={getPageHref({ page: "decks" })}
          deckHref={getPageHref({ page: "deck", deck: deckId })}
          renderHeader={(parts) => (
            <WebAppHeader
              homeHref="/_preview"
              decksHref={getPageHref({ page: "decks" })}
              authenticated={false}
              badge="preview"
              {...parts}
            />
          )}
        />
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col">
      <WebAppHeader
        homeHref="/_preview"
        decksHref={getPageHref({ page: "decks" })}
        authenticated={false}
        badge="preview"
        breadcrumb={
          page === "deck" ? (
            <Link
              to={getPageHref({ page: "decks" })}
              className="truncate text-muted-foreground hover:text-foreground"
            >
              Decks
            </Link>
          ) : undefined
        }
      />
      <main className="flex-1 overflow-auto">
        {page === "list" ? (
          <ListPreview videoHref={(youtubeId) => getWatchHref(youtubeId)} />
        ) : page === "decks" ? (
          <DecksPage
            source={studySource}
            deckHref={(id) => getPageHref({ page: "deck", deck: id })}
            studyHref={getStudyHref}
          />
        ) : page === "deck" ? (
          <DeckPage
            source={studySource}
            deckId={deckId}
            decksHref={getPageHref({ page: "decks" })}
            studyHref={getStudyHref(deckId)}
            statsHref={getPageHref({ page: "stats", deck: deckId })}
          />
        ) : (
          <WatchPreview
            storage={storage}
            youtubeId={searchParams.get("video") ?? PREVIEW_VIDEO_IDS[0]}
            startTime={getStartTime(searchParams)}
            listHref={getPageHref({ page: "list" })}
          />
        )}
      </main>
    </div>
  );
}

function ListPreview({
  videoHref,
}: {
  videoHref: (youtubeId: string) => string;
}) {
  const [entries, setEntries] = useState(createPreviewListEntries);

  const sync: VideoListSync = {
    authenticated: true,
    isPending: false,
    serverError: undefined,
    entries,
    syncing: new Set(),
    onPull: async () => {},
    onPush: async () => {},
    onDelete: async (deleted) =>
      setEntries((current) =>
        current.filter((entry) => entry.youtubeId !== deleted.youtubeId),
      ),
    onSetArchived: ({ id, archived }) =>
      setEntries((current) =>
        current.map((entry) =>
          entry.serverId === id
            ? {
                ...entry,
                archivedAt: archived ? new Date().toISOString() : undefined,
              }
            : entry,
        ),
      ),
    refetch: async () => {},
  };

  return <VideoList entries={[]} videoHref={videoHref} sync={sync} />;
}

function WatchPreview({
  storage,
  youtubeId,
  startTime,
  listHref,
}: {
  storage: CaptionStorage;
  youtubeId: string;
  startTime?: number;
  listHref: string;
}) {
  const sync = createPreviewSync(youtubeId);
  return (
    <VideoViewer
      key={youtubeId}
      storage={storage}
      youtubeId={youtubeId}
      startTime={startTime}
      useSync={() => sync}
      videoListPageTarget={{ type: "link", href: listHref }}
    />
  );
}

/** A sync status whose actions do nothing, since the preview has no server */
function createPreviewSync(youtubeId: string): SyncStatus {
  return {
    state: youtubeId === PREVIEW_SERVER_ONLY_VIDEO_ID ? "pull" : "synced",
    onCheck: () => {},
    onPush: () => {},
    onPull: () => {},
  };
}
