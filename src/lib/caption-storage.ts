import { withUseValue } from "../components/use-store-value.ts";
import { createStore } from "../utils/store.ts";
import type { MergedCaption } from "./caption-merge.ts";
import type { ExtensionBookmark } from "./extension-bookmarks.ts";
import type { ServerVideo } from "./video-data.ts";

export interface PersistedCaptionSession {
  youtubeId: string;
  title: string;
  channelName: string;
  channelId: string;
  duration: number;
  vssId1: string;
  vssId2: string;
  captions: MergedCaption[];
  bookmarks: ExtensionBookmark[];
}

export type VideoIndexEntry = {
  youtubeId: string;
  title: string;
  channelName: string;
  bookmarkCount: number;
  /**
   * When the content was last edited, on whichever device or server made the
   * edit. Push and pull copy it unchanged.
   */
  editedAt: string;
  /** editedAt at the last push or pull */
  syncedEditedAt?: string;
  /**
   * When the video was archived, as the server last reported it. The server
   * owns the flag, and the copy here lets the list filter offline.
   */
  archivedAt?: string;
};

export type StorageNotice = { type: "videoIndex"; entries: VideoIndexEntry[] };

export type StorageListener = (notice: StorageNotice) => void;

/**
 * Keeps two records per video: its caption session, saved for every video
 * opened with captions, and its video index entry, which lists the video and
 * records its sync. Only some videos have an entry, so videos that were only
 * watched stay out of the list. `saveSession` adds one as its rules say, and
 * `ensureVideoIndexEntry` adds one on request.
 */
export interface CaptionStorage {
  getSession(youtubeId: string): Promise<PersistedCaptionSession | undefined>;
  /**
   * Also updates the video's index entry when the session has bookmarks, is
   * already indexed, or is saved as synced. `syncedEditedAt` marks the session
   * as the copy synced at that edit time, as after a pull, so it is recorded as
   * both the entry's edit time and its last sync.
   */
  saveSession(
    session: PersistedCaptionSession,
    options?: { syncedEditedAt?: string },
  ): Promise<void>;
  ensureVideoIndexEntry(youtubeId: string): Promise<void>;
  deleteVideo(youtubeId: string): Promise<void>;
  markSynced(options: { youtubeId: string; editedAt: string }): Promise<void>;
  /**
   * Copies each video's archive time from the server's video list to its index
   * entry, and clears it from entries the list doesn't have.
   */
  saveArchivedAt(
    serverVideos: Pick<ServerVideo, "youtubeId" | "archivedAt">[],
  ): Promise<void>;
  getVideoIndexEntry(youtubeId: string): Promise<VideoIndexEntry | undefined>;
  listVideoIndex(): Promise<VideoIndexEntry[]>;
  subscribe(listener: StorageListener): () => void;
}

/**
 * In-memory copy of the stored index, for components that read it as they
 * render.
 */
export const videoIndexStore = createVideoIndexStore();

function createVideoIndexStore() {
  const store = withUseValue(
    createStore<{ entries: VideoIndexEntry[] }>({ entries: [] }),
  );

  const connect = async (storage: CaptionStorage) => {
    // Subscribe before loading so a change made during the load isn't lost.
    storage.subscribe((notice) => {
      if (notice.type === "videoIndex") {
        store.update({ entries: notice.entries });
      }
    });
    store.update({ entries: await storage.listVideoIndex() });
  };

  return { ...store, connect };
}
