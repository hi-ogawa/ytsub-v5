import { createTransact } from "../utils/idb.ts";
import type {
  CaptionStorage,
  PersistedCaptionSession,
  StorageListener,
  StorageNotice,
  VideoIndexEntry,
} from "./caption-storage.ts";

const DB_NAME = "zamak";
const DB_VERSION = 3;

type Stores = { sessions: PersistedCaptionSession; videos: VideoIndexEntry };

const STORE_NAMES: { [K in keyof Stores]: string } = {
  sessions: "caption-sessions",
  videos: "videos",
};

/** A video index entry as stored before version 3 */
type VideoIndexEntryV2 = {
  youtubeId: string;
  title: string;
  channelName: string;
  bookmarkCount: number;
  updatedAt: string;
  syncedAt?: string;
  syncedServerUpdatedAt?: string;
};

const transact = createTransact<Stores>({
  name: DB_NAME,
  version: DB_VERSION,
  storeNames: STORE_NAMES,
  upgrade(db, oldVersion, transaction) {
    if (oldVersion < 1) {
      db.createObjectStore(STORE_NAMES.sessions, { keyPath: "youtubeId" });
    }
    if (oldVersion < 2) {
      db.createObjectStore(STORE_NAMES.videos, { keyPath: "youtubeId" });
    }
    if (oldVersion < 3) {
      // Entries from before editedAt existed take their last local write.
      // A synced entry's base becomes the server time recorded at its last
      // sync, which the server's edited_at started from. An entry unchanged
      // since then takes the same value as its editedAt, so it stays synced.
      const videos = transaction.objectStore(STORE_NAMES.videos);
      videos.openCursor().onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (!cursor) {
          return;
        }
        const { updatedAt, syncedAt, syncedServerUpdatedAt, ...entry } =
          cursor.value as VideoIndexEntryV2;
        const unchanged =
          syncedServerUpdatedAt && syncedAt && updatedAt <= syncedAt;
        cursor.update({
          ...entry,
          editedAt: unchanged ? syncedServerUpdatedAt : updatedAt,
          syncedEditedAt: syncedServerUpdatedAt,
        } satisfies VideoIndexEntry);
        cursor.continue();
      };
    }
  },
});

class IdbCaptionStorage implements CaptionStorage {
  listeners = new Set<StorageListener>();

  getSession: CaptionStorage["getSession"] = (youtubeId) =>
    transact(["sessions"], "readonly", ({ sessions }) =>
      sessions.get(youtubeId),
    );

  saveSession: CaptionStorage["saveSession"] = async (session, options) => {
    const entries = await transact(
      ["sessions", "videos"],
      "readwrite",
      async ({ sessions, videos }) => {
        sessions.put(session);
        const existing = await videos.get(session.youtubeId);
        const syncedEditedAt = options?.syncedEditedAt;
        if (!existing && !syncedEditedAt && !session.bookmarks.length) {
          return;
        }
        videos.put(
          toVideoIndexEntry(session, {
            editedAt: syncedEditedAt ?? new Date().toISOString(),
            syncedEditedAt: syncedEditedAt ?? existing?.syncedEditedAt,
            archivedAt: existing?.archivedAt,
          }),
        );
        return videos.getAll();
      },
    );
    if (entries) {
      this.notify({ type: "videoIndex", entries });
    }
  };

  ensureVideoIndexEntry: CaptionStorage["ensureVideoIndexEntry"] = async (
    youtubeId,
  ) => {
    const entries = await transact(
      ["sessions", "videos"],
      "readwrite",
      async ({ sessions, videos }) => {
        if (await videos.get(youtubeId)) {
          return;
        }
        const session = await sessions.get(youtubeId);
        if (!session) {
          throw new Error("No local session found");
        }
        videos.put(
          toVideoIndexEntry(session, { editedAt: new Date().toISOString() }),
        );
        return videos.getAll();
      },
    );
    if (entries) {
      this.notify({ type: "videoIndex", entries });
    }
  };

  deleteVideo: CaptionStorage["deleteVideo"] = async (youtubeId) => {
    const entries = await transact(
      ["sessions", "videos"],
      "readwrite",
      async ({ sessions, videos }) => {
        sessions.delete(youtubeId);
        videos.delete(youtubeId);
        return videos.getAll();
      },
    );
    this.notify({ type: "videoIndex", entries });
  };

  markSynced: CaptionStorage["markSynced"] = async ({
    youtubeId,
    editedAt,
  }) => {
    const entries = await transact(
      ["videos"],
      "readwrite",
      async ({ videos }) => {
        const existing = await videos.get(youtubeId);
        if (existing) {
          videos.put({
            ...existing,
            syncedEditedAt: editedAt,
          });
        }
        return videos.getAll();
      },
    );
    this.notify({ type: "videoIndex", entries });
  };

  saveArchivedAt: CaptionStorage["saveArchivedAt"] = async (serverVideos) => {
    const archivedAtById = new Map(
      serverVideos.map((video) => [
        video.youtubeId,
        video.archivedAt ?? undefined,
      ]),
    );
    const entries = await transact(
      ["videos"],
      "readwrite",
      async ({ videos }) => {
        // Every list refresh calls this, so an unchanged index writes nothing
        // and notifies no one
        let changed = false;
        for (const entry of await videos.getAll()) {
          const archivedAt = archivedAtById.get(entry.youtubeId);
          if (entry.archivedAt !== archivedAt) {
            videos.put({ ...entry, archivedAt });
            changed = true;
          }
        }
        return changed ? videos.getAll() : undefined;
      },
    );
    if (entries) {
      this.notify({ type: "videoIndex", entries });
    }
  };

  getVideoIndexEntry: CaptionStorage["getVideoIndexEntry"] = (youtubeId) =>
    transact(["videos"], "readonly", ({ videos }) => videos.get(youtubeId));

  listVideoIndex: CaptionStorage["listVideoIndex"] = () =>
    transact(["videos"], "readonly", ({ videos }) => videos.getAll());

  subscribe: CaptionStorage["subscribe"] = (listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  notify(notice: StorageNotice) {
    for (const listener of this.listeners) {
      listener(notice);
    }
  }
}

export const idbCaptionStorage = new IdbCaptionStorage();

function toVideoIndexEntry(
  session: PersistedCaptionSession,
  fields: Pick<VideoIndexEntry, "editedAt" | "syncedEditedAt" | "archivedAt">,
): VideoIndexEntry {
  return {
    youtubeId: session.youtubeId,
    title: session.title,
    channelName: session.channelName,
    bookmarkCount: session.bookmarks.length,
    ...fields,
  };
}
