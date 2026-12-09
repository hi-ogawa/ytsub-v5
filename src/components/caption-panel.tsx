import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { captionPanelPreferences } from "../lib/caption-panel-preferences.ts";
import type {
  CaptionPanelRuntime,
  CaptionPanelState,
  CaptionSession,
} from "../lib/caption-panel-runtime.ts";
import type { UseSync } from "../lib/sync.ts";
import { getLangNameFromVssId } from "../lib/youtube.ts";
import { CaptionPanelContent } from "./caption-panel-content.tsx";
import {
  SettingsDropdown,
  SettingsDropdownSkeleton,
} from "./settings-menu.tsx";
import { SyncIndicator } from "./sync-indicator.tsx";
import { TrackPicker } from "./track-picker.tsx";
import type { YouTubePlayer } from "./youtube-player.tsx";

/**
 * How the caption panel opens the video list. The web app links to its
 * own route, while a YouTube page can't link to the extension's page, so the
 * extension opens it through a handler.
 */
export type VideoListPageTarget =
  | { type: "link"; href: string }
  | { type: "handler"; onOpen: () => void };

export function CaptionPanel({
  runtime,
  player,
  useSync,
  videoListPageTarget,
  getReferenceUrl,
}: {
  runtime: CaptionPanelRuntime;
  player?: YouTubePlayer;
  useSync: UseSync;
  videoListPageTarget: VideoListPageTarget;
  getReferenceUrl: (time: number) => string;
}) {
  const restoreQuery = useQuery({
    queryKey: ["caption-panel-restore", runtime.youtubeId],
    queryFn: async () => {
      await runtime.restore();
      return true;
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  useEffect(() => {
    if (player) {
      return runtime.attachPlayer(player);
    }
  }, [runtime, player]);

  const state = useSyncExternalStore(
    runtime.store.subscribe,
    runtime.store.get,
  );

  if (restoreQuery.error) {
    return <PanelMessage error>{String(restoreQuery.error)}</PanelMessage>;
  }

  // Restoring is only the storage read, which usually ends before the message
  // appears. In the extension, the first read can wait on the storage frame
  // until it times out, and the message keeps that wait from looking like a
  // blank, broken panel.
  if (state.restoring) {
    return (
      <div className="h-full" data-delayed-reveal>
        <PanelMessage>Loading…</PanelMessage>
      </div>
    );
  }

  if (state.session) {
    return (
      <CaptionPanelWithSession
        runtime={runtime}
        state={state}
        session={state.session}
        useSync={useSync}
        videoListPageTarget={videoListPageTarget}
        getReferenceUrl={getReferenceUrl}
      />
    );
  }

  if (!runtime.trackSource) {
    return <CaptionPanelNotStored runtime={runtime} useSync={useSync} />;
  }
  if (state.loadingTracks) {
    return <PanelMessage>Loading subtitles…</PanelMessage>;
  }
  if (state.tracksError) {
    return <PanelMessage error>{String(state.tracksError)}</PanelMessage>;
  }
  return <CaptionPanelLoading runtime={runtime} state={state} />;
}

function PanelMessage({
  error,
  children,
}: {
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex h-full items-center justify-center text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}
    >
      {children}
    </div>
  );
}

/** Without a track source, the session can only come from the server. */
function CaptionPanelNotStored({
  runtime,
  useSync,
}: {
  runtime: CaptionPanelRuntime;
  useSync: UseSync;
}) {
  const sync = useSync({ youtubeId: runtime.youtubeId });

  if (sync.state === "checking") {
    return <PanelMessage>Loading…</PanelMessage>;
  }

  if (sync.state === "pull" || sync.state === "syncing") {
    return (
      <PanelMessage>
        <div className="flex flex-col items-center gap-3 px-4 text-center">
          <p>This video is on the server but not on this device yet.</p>
          <button
            type="button"
            className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            disabled={sync.state === "syncing"}
            onClick={() => sync.onPull(runtime)}
          >
            {sync.state === "syncing" ? "Downloading…" : "Download"}
          </button>
          {sync.error ? (
            <p className="text-xs text-destructive" data-testid="sync-error">
              {sync.error}
            </p>
          ) : null}
        </div>
      </PanelMessage>
    );
  }

  // Signed out, not on the server, or the server unreachable. The bookmarks
  // page holds sign-in and lists what can be pulled.
  return (
    <PanelMessage>
      <p className="px-4 text-center">
        This video isn't on this device yet. Pull it from its card on the{" "}
        <Link to="/" className="text-primary underline">
          video list
        </Link>
        .
      </p>
    </PanelMessage>
  );
}

function CaptionPanelLoading({
  runtime,
  state,
}: {
  runtime: CaptionPanelRuntime;
  state: CaptionPanelState;
}) {
  const { selectedVssId1, selectedVssId2, building, buildError, tracks } =
    state;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center border-b">
        <div className="min-w-0 flex-1">
          <TrackPicker
            tracks={tracks}
            selectedVssId1={selectedVssId1}
            selectedVssId2={selectedVssId2}
            onSelect={(v1, v2) =>
              runtime.selectTracks({ vssId1: v1, vssId2: v2 })
            }
          />
        </div>
        <SettingsDropdownSkeleton />
      </div>

      {buildError ? (
        <PanelMessage error>{String(buildError)}</PanelMessage>
      ) : building ? (
        <PanelMessage>Loading subtitles…</PanelMessage>
      ) : null}
    </div>
  );
}

function CaptionPanelWithSession({
  runtime,
  state,
  session,
  useSync,
  videoListPageTarget,
  getReferenceUrl,
}: {
  runtime: CaptionPanelRuntime;
  state: CaptionPanelState;
  session: CaptionSession;
  useSync: UseSync;
  videoListPageTarget: VideoListPageTarget;
  getReferenceUrl: (time: number) => string;
}) {
  const [autoScroll, setAutoScroll] =
    captionPanelPreferences.useValue("autoScroll");
  const [textSize, setTextSize] = captionPanelPreferences.useValue("textSize");
  const { tracks, loadingTracks, tracksError } = state;
  const sync = useSync({ youtubeId: runtime.youtubeId });

  return (
    <div
      className="flex h-full flex-col"
      style={{ "--caption-text-size": `${textSize}px` } as React.CSSProperties}
    >
      <div className="flex items-center border-b gap-1">
        {loadingTracks || tracks.length > 0 ? (
          <div className="min-w-0 flex-1">
            <TrackPicker
              tracks={tracks}
              selectedVssId1={session.vssId1}
              selectedVssId2={session.vssId2}
              onSelect={(v1, v2) =>
                runtime.selectTracks({ vssId1: v1, vssId2: v2 })
              }
              disabled={session.bookmarks.length > 0}
              loading={loadingTracks}
            />
          </div>
        ) : (
          <span className="flex-1 px-2 py-1 text-sm text-muted-foreground lg:py-1.5">
            {getLangNameFromVssId(session.vssId1)} ·{" "}
            {getLangNameFromVssId(session.vssId2)}
          </span>
        )}
        <SyncIndicator
          sync={sync}
          runtime={runtime}
          videoListPageTarget={videoListPageTarget}
        />
        <SettingsDropdown
          runtime={runtime}
          session={session}
          tracks={tracks}
          autoScroll={autoScroll}
          onSetAutoScroll={setAutoScroll}
          textSize={textSize}
          onSetTextSize={setTextSize}
          videoListPageTarget={videoListPageTarget}
          onEdited={() => sync.onPushAfterEdit(runtime)}
        />
      </div>
      {sync.error ? (
        <div
          className="border-b px-2 py-1 text-xs text-destructive"
          data-testid="sync-error"
        >
          {sync.error}
        </div>
      ) : null}
      {tracksError ? (
        <div
          className="border-b px-2 py-1 text-xs text-destructive"
          data-testid="tracks-error"
        >
          Can't load other caption tracks: {String(tracksError)}
        </div>
      ) : null}
      <CaptionPanelContent
        runtime={runtime}
        session={session}
        autoScroll={autoScroll}
        getReferenceUrl={getReferenceUrl}
        onEdited={() => sync.onPushAfterEdit(runtime)}
      />
    </div>
  );
}
