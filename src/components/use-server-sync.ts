import { serverSessionToLocal } from "../lib/caption-session.ts";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import { orpc } from "../lib/rpc-client.ts";
import type { SyncStatus } from "../lib/sync.ts";
import { useSyncStatus } from "./use-sync-status.ts";

/**
 * Per-video sync through the RPC client, which the web app and the extension's
 * page each configure to call the server directly
 */
export function useServerSync({
  storage,
  youtubeId,
}: {
  storage: CaptionStorage;
  youtubeId: string;
}): SyncStatus {
  return useSyncStatus({
    storage,
    youtubeId,
    transport: {
      checkServer: async () => {
        const { authenticated } = await orpc.auth.check.call({});
        if (!authenticated) {
          return { authenticated };
        }
        const data = await orpc.videos.getVideoEditedAt.call({ youtubeId });
        return { authenticated, serverEditedAt: data?.editedAt };
      },
      push: async (runtime) => {
        const entry = await storage.getVideoIndexEntry(youtubeId);
        if (!entry) {
          throw new Error("No local index entry found");
        }
        return orpc.videos.importVideo.call(
          runtime.toImportVideoInput({ editedAt: entry.editedAt }),
        );
      },
      fetchSession: async () => {
        const data = await orpc.videos.getFullSession.call({ youtubeId });
        if (!data) {
          throw new Error("Video not found on server");
        }
        return {
          session: serverSessionToLocal(data),
          editedAt: data.video.editedAt,
        };
      },
    },
  });
}
