import type { VideoListEntry } from "../../components/use-video-list-sync.ts";
import { saveImportVideoInput } from "../../lib/caption-session.ts";
import type { ImportVideoInput } from "../../lib/video-data.ts";
import { HOUR_MS } from "../../utils/date.ts";
import { MemoryCaptionStorage } from "./memory-caption-storage.ts";

/** The seed videos, which `pnpm db:seed` loads into the local database */
const SEED_VIDEOS = Object.values(
  import.meta.glob<ImportVideoInput>("/scripts/db-seed-json/*/import.json", {
    eager: true,
    import: "default",
  }),
);

export const PREVIEW_VIDEO_IDS = SEED_VIDEOS.map(
  (data) => data.video.youtubeId,
);

/** A video only on the server, which the list offers to pull */
export const PREVIEW_SERVER_ONLY_VIDEO_ID = "aK8Yh3RTBUY";

export async function createPreviewStorage() {
  const storage = new MemoryCaptionStorage();
  for (const data of SEED_VIDEOS) {
    await saveImportVideoInput(storage, data);
  }
  return storage;
}

/**
 * One card per sync badge the list can show. The last one exists only on the
 * server, so it has no session and no bookmark count, and it is archived, so
 * the list hides it until shown.
 */
export function createPreviewListEntries(): VideoListEntry[] {
  const statuses = ["synced", "push", "conflict"] as const;
  const localEntries = SEED_VIDEOS.map((data, index) => ({
    youtubeId: data.video.youtubeId,
    title: data.video.title,
    channelName: data.video.channelName ?? "",
    bookmarkCount: data.bookmarks?.length ?? 0,
    editedAt: hoursAgo(index * 20 + 1),
    syncStatus: statuses[index % statuses.length],
    serverId: index + 1,
  }));
  return [
    ...localEntries,
    {
      youtubeId: PREVIEW_SERVER_ONLY_VIDEO_ID,
      title:
        "260302 타이베이콘서트를 마무리하며. | 유연 코스모 라이브 | YooYeon Cosmo LIVE",
      channelName: "주주",
      editedAt: hoursAgo(72),
      archivedAt: hoursAgo(24),
      syncStatus: "pull",
      serverId: localEntries.length + 1,
    },
  ];
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * HOUR_MS).toISOString();
}
