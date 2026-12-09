import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { CaptionPanelRuntime } from "../lib/caption-panel-runtime.ts";
import type {
  CaptionStorage,
  PersistedCaptionSession,
} from "../lib/caption-storage.ts";
import {
  type SyncState,
  type SyncStatus,
  computeSyncState,
} from "../lib/sync.ts";
import { useVideoIndexEntry } from "./use-video-index-entry.ts";

/**
 * How long edits stay quiet before a synced video pushes on its own. Picking
 * words comes in bursts, and each push rewrites the video's bookmarks against
 * D1's daily write limit, so a session usually pushes once or twice.
 */
const AUTO_PUSH_DELAY_MS = 30_000;

/**
 * How a client reaches the server for one video's sync. The extension goes
 * through its background and the web app calls the server directly, and
 * everything else about sync is the same.
 */
export type SyncTransport = {
  checkServer: () => Promise<{
    authenticated: boolean;
    serverEditedAt?: string;
  }>;
  /** Pushes the stored session with the edit times of its index entry */
  push: () => Promise<{ editedAt: string }>;
  fetchSession: () => Promise<{
    session: PersistedCaptionSession;
    editedAt: string;
  }>;
};

type SyncAction =
  | { direction: "push"; auto: boolean }
  | { direction: "pull"; runtime: CaptionPanelRuntime };

/** Per-video sync for the caption panel, over a client's transport. */
export function useSyncStatus({
  storage,
  youtubeId,
  transport,
}: {
  storage: CaptionStorage;
  youtubeId: string;
  transport: SyncTransport;
}): SyncStatus {
  const queryClient = useQueryClient();
  const entryQuery = useVideoIndexEntry({ storage, youtubeId });

  const serverQueryKey = ["sync-server-state", youtubeId];
  const serverQuery = useQuery({
    queryKey: serverQueryKey,
    queryFn: () => transport.checkServer(),
    // The extension's content script turns focus refetching off by default.
    refetchOnWindowFocus: true,
  });

  // Tracks only checks the user clicks for, so they show the spinner.
  // `isRefetching` would also cover focus refetches, which keep the last
  // state on screen instead.
  const checkMutation = useMutation({
    mutationFn: () => serverQuery.refetch(),
  });

  const syncMutation = useMutation({
    mutationFn: async (action: SyncAction) => {
      if (action.direction === "push") {
        // Push replaces the server copy wholesale, so a push started from a
        // stale status would drop edits made on another device since the last
        // check. Pull needs no such check, because local edits recompute the
        // status at once.
        const latestSyncState = await transport.checkServer();
        queryClient.setQueryData(serverQueryKey, latestSyncState);
        const localEntry = await storage.getVideoIndexEntry(youtubeId);
        const times = {
          localEditedAt: localEntry?.editedAt,
          syncedEditedAt: localEntry?.syncedEditedAt,
          serverEditedAt: latestSyncState.serverEditedAt,
        };
        if (action.auto) {
          // Whatever stops it, such as another device's push, already shows
          // in the status
          if (!latestSyncState.authenticated || !isAutoPushReady(times)) {
            return;
          }
        } else {
          if (!latestSyncState.authenticated) {
            throw new Error("signed out");
          }
          const latestState = computeSyncState(times);
          if (latestState !== "push" && latestState !== "empty") {
            throw new Error("the server copy changed on another device");
          }
        }
        await storage.ensureVideoIndexEntry(youtubeId);
        const { editedAt } = await transport.push();
        await storage.markSynced({ youtubeId, editedAt });
      } else {
        const { session, editedAt } = await transport.fetchSession();
        await storage.saveSession(session, { syncedEditedAt: editedAt });
        action.runtime.loadSession(session);
      }
    },
    onSuccess: () => serverQuery.refetch(),
    // A push the server rejects because another device pushed first then
    // shows as a conflict. A failed check keeps the last state, so with the
    // server unreachable the push stays one click away.
    onError: async () => {
      const latestSyncState = await transport.checkServer().catch(() => {});
      if (latestSyncState) {
        queryClient.setQueryData(serverQueryKey, latestSyncState);
      }
    },
  });

  const localEntry = entryQuery.data ?? undefined;
  const autoPushEditedAt =
    serverQuery.data?.authenticated &&
    !syncMutation.isPending &&
    isAutoPushReady({
      localEditedAt: localEntry?.editedAt,
      syncedEditedAt: localEntry?.syncedEditedAt,
      serverEditedAt: serverQuery.data.serverEditedAt,
    })
      ? localEntry?.editedAt
      : undefined;
  const { mutate } = syncMutation;

  // Pushes a synced video once its edits go quiet, restarting the wait on
  // each edit, or at once when the page is hidden or closed
  useEffect(() => {
    if (!autoPushEditedAt) {
      return;
    }
    const push = () => {
      cleanup();
      mutate({ direction: "push", auto: true });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        push();
      }
    };
    const timer = setTimeout(push, AUTO_PUSH_DELAY_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
    const cleanup = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
    return cleanup;
  }, [autoPushEditedAt, mutate]);

  const getState = (): SyncState => {
    if (syncMutation.isPending) {
      return "syncing";
    }
    if (serverQuery.isPending || checkMutation.isPending) {
      return "checking";
    }
    if (serverQuery.isError) {
      return "error";
    }
    if (!serverQuery.data.authenticated) {
      return "unauthenticated";
    }
    if (entryQuery.isPending) {
      return "checking";
    }
    return computeSyncState({
      localEditedAt: localEntry?.editedAt,
      syncedEditedAt: localEntry?.syncedEditedAt,
      serverEditedAt: serverQuery.data.serverEditedAt,
    });
  };

  const { error, variables } = syncMutation;

  return {
    state: getState(),
    error: error
      ? `${variables?.direction === "pull" ? "Download" : "Upload"} failed: ${error.message}`
      : undefined,
    onCheck: () => checkMutation.mutate(),
    onPush: () => syncMutation.mutate({ direction: "push", auto: false }),
    onPull: (runtime) => syncMutation.mutate({ direction: "pull", runtime }),
  };
}

/**
 * Only a video that was in sync before its local edits pushes on its own. A
 * first push is a deliberate step, and a pull or a conflict replaces data.
 */
function isAutoPushReady(times: {
  localEditedAt?: string;
  syncedEditedAt?: string;
  serverEditedAt?: string;
}): boolean {
  return (
    times.serverEditedAt !== undefined && computeSyncState(times) === "push"
  );
}
