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
 * How a client reaches the server for one video's sync. The extension goes
 * through its background and the web app calls the server directly, and
 * everything else about sync is the same.
 */
export type SyncTransport = {
  checkServer: () => Promise<{
    authenticated: boolean;
    serverEditedAt?: string;
  }>;
  push: (runtime: CaptionPanelRuntime) => Promise<{ editedAt: string }>;
  fetchSession: () => Promise<{
    session: PersistedCaptionSession;
    editedAt: string;
  }>;
};

type SyncAction = "push" | "pull" | "push-after-edit";

/**
 * Per-video sync for the caption panel, over a client's transport. Each edit
 * of a video that was in sync pushes it, and other pushes and pulls wait for a
 * click (docs/concepts/data-and-sync.md).
 */
export function useSyncStatus({
  storage,
  runtime,
  transport,
}: {
  storage: CaptionStorage;
  runtime: CaptionPanelRuntime;
  transport: SyncTransport;
}): SyncStatus {
  const { youtubeId } = runtime;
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
      if (action === "pull") {
        const { session, editedAt } = await transport.fetchSession();
        await storage.saveSession(session, { syncedEditedAt: editedAt });
        runtime.loadSession(session);
        return;
      }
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
      if (action === "push-after-edit") {
        // A video that wasn't in sync before the edit, or is signed out,
        // keeps the status it shows
        if (!latestSyncState.authenticated || !isPushedAfterEdit(times)) {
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
      const { editedAt } = await transport.push(runtime);
      await storage.markSynced({ youtubeId, editedAt });
    },
    onSuccess: () => serverQuery.refetch(),
    // One at a time, so the check of a push after an edit made during
    // another push sees that push as this device's, not as a conflict
    scope: { id: `sync-${youtubeId}` },
  });

  const { mutate } = syncMutation;
  useEffect(
    () => runtime.subscribeEdits(() => mutate("push-after-edit")),
    [runtime, mutate],
  );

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
    const localEntry = entryQuery.data ?? undefined;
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
      ? `${variables === "pull" ? "Download" : "Upload"} failed: ${error.message}`
      : undefined,
    onCheck: () => checkMutation.mutate(),
    onPush: () => mutate("push"),
    onPull: () => mutate("pull"),
  };
}

/**
 * Only a video that was in sync before the edit pushes after it, because a
 * first push is a deliberate step, and a pull or a conflict replaces data.
 */
function isPushedAfterEdit(times: {
  localEditedAt?: string;
  syncedEditedAt?: string;
  serverEditedAt?: string;
}): boolean {
  return (
    times.serverEditedAt !== undefined && computeSyncState(times) === "push"
  );
}
