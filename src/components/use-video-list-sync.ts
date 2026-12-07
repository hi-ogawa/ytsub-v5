import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  serverSessionToLocal,
  sessionToImportVideoInput,
} from "../lib/caption-session.ts";
import {
  type CaptionStorage,
  type VideoIndexEntry,
  videoIndexStore,
} from "../lib/caption-storage.ts";
import { orpc } from "../lib/rpc-client.ts";
import { type ComputedSyncState, computeSyncState } from "../lib/sync.ts";
import type { ServerVideo } from "../lib/video-data.ts";

export type VideoListSync = ReturnType<typeof useVideoListSync>;

export type VideoListEntry = {
  youtubeId: string;
  title: string;
  channelName: string;
  /**
   * Absent for a video that exists only on the server, whose video list has
   * no bookmark count
   */
  bookmarkCount?: number;
  editedAt: string;
  archivedAt?: string;
  syncStatus?: ComputedSyncState;
  serverId?: number;
  serverEditedAt?: string;
};

/**
 * Sync status, push, and pull for every video on the video list. The web app
 * and the extension share it because both list pages run on their app's own
 * origin, where they read storage and call the server directly.
 */
export function useVideoListSync(storage: CaptionStorage) {
  const [videoIndex] = videoIndexStore.useValue("entries");

  const authQuery = useQuery(orpc.auth.check.queryOptions());
  const authenticated = authQuery.data?.authenticated === true;

  // Archived videos are included, because a video missing from the list counts
  // as deleted on the server
  const listInput = { limit: 200, includeArchived: true };
  const serverQuery = useQuery({
    queryKey: orpc.videos.listVideos.queryKey({ input: listInput }),
    queryFn: async () => {
      const data = await orpc.videos.listVideos.call(listInput);
      await storage.saveArchivedAt(data.items);
      return data;
    },
    enabled: authenticated,
    select: (data) => mergeVideoEntries(videoIndex, data.items),
  });

  const [syncing, setSyncing] = useState<Set<string>>(new Set());

  const withSyncing = async (youtubeId: string, fn: () => Promise<void>) => {
    setSyncing((s) => new Set(s).add(youtubeId));
    try {
      await fn();
      serverQuery.refetch();
    } catch (error) {
      console.error("[zamak sync]", error);
      toast.error(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setSyncing((s) => {
        const next = new Set(s);
        next.delete(youtubeId);
        return next;
      });
    }
  };

  const onPush = async (youtubeId: string) => {
    await withSyncing(youtubeId, async () => {
      const session = await storage.getSession(youtubeId);
      if (!session) {
        throw new Error("No local session found");
      }
      const entry = await storage.getVideoIndexEntry(youtubeId);
      if (!entry) {
        throw new Error("No local index entry found");
      }
      const result = await orpc.videos.importVideo.call(
        sessionToImportVideoInput(session, { editedAt: entry.editedAt }),
      );
      await storage.markSynced({ youtubeId, editedAt: result.editedAt });
    });
  };

  const onPull = async (youtubeId: string) => {
    await withSyncing(youtubeId, async () => {
      const data = await orpc.videos.getFullSession.call({ youtubeId });
      if (!data) {
        throw new Error("Video not found on server");
      }
      await storage.saveSession(serverSessionToLocal(data), {
        syncedEditedAt: data.video.editedAt,
      });
    });
  };

  const deleteMutation = useMutation(orpc.videos.deleteVideo.mutationOptions());

  /**
   * Local data goes only after the server delete succeeds, so a failed delete
   * keeps any unpushed local changes
   */
  const onDelete = async (entry: VideoListEntry) => {
    if (entry.serverId) {
      try {
        await deleteMutation.mutateAsync({ id: entry.serverId });
      } catch {
        // the global mutation toast reports the error
        return;
      }
    }
    await storage.deleteVideo(entry.youtubeId);
    if (entry.serverId) {
      serverQuery.refetch();
    }
  };

  const archiveMutation = useMutation(
    orpc.videos.setArchived.mutationOptions(),
  );

  const onSetArchived = async (youtubeId: string, archived: boolean) => {
    try {
      await archiveMutation.mutateAsync({ youtubeId, archived });
    } catch {
      // the global mutation toast reports the error
      return;
    }
    await serverQuery.refetch();
  };

  const isPending =
    authQuery.isLoading || (authenticated && serverQuery.isLoading);
  const entries: VideoListEntry[] = serverQuery.data ?? videoIndex;
  const serverError =
    authQuery.error ??
    (authenticated ? serverQuery.error : undefined) ??
    undefined;

  return {
    authenticated,
    isPending,
    serverError,
    entries,
    syncing,
    onPull,
    onPush,
    onDelete,
    onSetArchived,
    refetch: async () => {
      const result = await authQuery.refetch();
      if (result.data?.authenticated) {
        serverQuery.refetch();
      }
    },
  };
}

function mergeVideoEntries(
  localEntries: VideoIndexEntry[],
  serverVideos: ServerVideo[],
): VideoListEntry[] {
  const merged = new Map<string, VideoListEntry>();

  for (const local of localEntries) {
    const server = serverVideos.find((v) => v.youtubeId === local.youtubeId);
    const status = computeSyncState({
      localEditedAt: local.editedAt,
      syncedEditedAt: local.syncedEditedAt,
      serverEditedAt: server?.editedAt,
    });
    merged.set(local.youtubeId, {
      youtubeId: local.youtubeId,
      title: local.title,
      channelName: local.channelName,
      bookmarkCount: local.bookmarkCount,
      editedAt: local.editedAt,
      serverId: server?.id,
      serverEditedAt: server?.editedAt,
      archivedAt: server?.archivedAt ?? undefined,
      syncStatus: status,
    });
  }

  for (const server of serverVideos) {
    if (!merged.has(server.youtubeId)) {
      merged.set(server.youtubeId, {
        youtubeId: server.youtubeId,
        title: server.title,
        channelName: server.channelName,
        editedAt: server.editedAt,
        serverId: server.id,
        serverEditedAt: server.editedAt,
        archivedAt: server.archivedAt ?? undefined,
        syncStatus: "pull",
      });
    }
  }

  return Array.from(merged.values());
}
