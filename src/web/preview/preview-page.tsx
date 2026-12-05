import { createRouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { BookmarksPage } from "../../components/bookmarks-page.tsx";
import { DeckPage } from "../../components/deck-page.tsx";
import { DecksPage } from "../../components/decks-page.tsx";
import { ReviewPage } from "../../components/review-page.tsx";
import { OrpcContext, type OrpcUtils } from "../../components/use-orpc.ts";
import type { VideoListSync } from "../../components/use-video-list-sync.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import type { SyncStatus } from "../../lib/sync.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";
import { getStartTime, VideoViewer } from "../routes/video-viewer.tsx";
import {
  createPreviewListEntries,
  createPreviewStorage,
  PREVIEW_SERVER_ONLY_VIDEO_ID,
  PREVIEW_VIDEO_IDS,
} from "./preview-fixtures.ts";
import { createPreviewRouter } from "./preview-router.ts";

// The list, watch, deck, and review pages with fixture data, fake sync, and
// fake decks, for looking at the UI without logging in. Edits last until the
// page reloads. Keep tests off this page, so they run against what users run.

export async function loader() {
  const storage = await createPreviewStorage();
  const router = await createPreviewRouter({
    storage,
    youtubeIds: PREVIEW_VIDEO_IDS,
    serverOnlyYoutubeId: PREVIEW_SERVER_ONLY_VIDEO_ID,
  });
  const orpc: OrpcUtils = createTanstackQueryUtils(createRouterClient(router));
  return { storage, orpc };
}

/** Each page is a search param, and rerunning the loader for it would drop edits */
export function shouldRevalidate() {
  return false;
}

const PAGES = ["list", "watch", "decks", "deck", "review"] as const;

export function Component() {
  const { storage, orpc } = useLoaderData() as Awaited<
    ReturnType<typeof loader>
  >;
  return (
    <OrpcContext value={orpc}>
      <PreviewPage storage={storage} />
    </OrpcContext>
  );
}

function PreviewPage({ storage }: { storage: CaptionStorage }) {
  const [searchParams] = useSearchParams();
  const page =
    PAGES.find((entry) => entry === searchParams.get("page")) ?? "list";

  function getPageHref(params: Record<string, string>) {
    return `/_preview?${new URLSearchParams(params)}`;
  }

  function getReviewHref(deckId: string) {
    return getPageHref({ page: "review", deck: deckId });
  }

  function getWatchHref(youtubeId: string, time?: number) {
    return getPageHref({
      page: "watch",
      video: youtubeId,
      ...(time === undefined ? {} : { t: String(Math.floor(time)) }),
    });
  }

  const deckId = searchParams.get("deck") ?? "default";

  if (page === "review") {
    return (
      <div className="h-dvh">
        <ReviewPage
          storage={storage}
          deckId={deckId}
          decksHref={getPageHref({ page: "decks" })}
          videoListHref={getPageHref({ page: "list" })}
          videoHref={(youtubeId) => getWatchHref(youtubeId)}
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

  return (
    <div className="flex h-dvh flex-col">
      <WebAppHeader
        homeHref="/_preview"
        decksHref={getPageHref({ page: "decks" })}
        authenticated={false}
        badge="preview"
        breadcrumb={
          page === "deck" && (
            <Link
              to={getPageHref({ page: "decks" })}
              className="truncate text-muted-foreground hover:text-foreground"
            >
              Decks
            </Link>
          )
        }
      />
      <main className="flex-1 overflow-auto">
        {page === "list" ? (
          <ListPreview videoHref={(youtubeId) => getWatchHref(youtubeId)} />
        ) : page === "decks" ? (
          <DecksPage
            deckHref={(id) => getPageHref({ page: "deck", deck: id })}
            reviewHref={getReviewHref}
          />
        ) : page === "deck" ? (
          <DeckPage
            deckId={deckId}
            decksHref={getPageHref({ page: "decks" })}
            reviewHref={getReviewHref(deckId)}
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
    refetch: async () => {},
  };

  return <BookmarksPage entries={[]} videoHref={videoHref} sync={sync} />;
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
  const sync: SyncStatus = {
    state: youtubeId === PREVIEW_SERVER_ONLY_VIDEO_ID ? "pull" : "synced",
    onCheck: () => {},
    onPush: () => {},
    onPull: () => {},
  };
  return (
    <VideoViewer
      key={youtubeId}
      storage={storage}
      youtubeId={youtubeId}
      startTime={startTime}
      useSync={() => sync}
      bookmarksPageTarget={{ type: "link", href: listHref }}
    />
  );
}
