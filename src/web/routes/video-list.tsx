import { ExternalLink } from "lucide-react";
import { BookmarksPage } from "../../components/bookmarks-page.tsx";
import { useVideoListSync } from "../../components/use-video-list-sync.ts";
import { WebAppHeader } from "../../components/web-app-header.tsx";
import {
  type CaptionStorage,
  videoIndexStore,
} from "../../lib/caption-storage.ts";

const CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/zamak/gkonhebhbkfoeggebiipfbblfecdbabn";

function WebAppEmptyState() {
  return (
    <div className="space-y-3 text-sm text-muted-foreground">
      <p>No bookmarked videos yet.</p>
      <p>
        Install the{" "}
        <a
          href={CHROME_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary underline"
        >
          Chrome extension
          <ExternalLink className="size-3" />
        </a>{" "}
        to bookmark vocabulary from YouTube videos, then sync them here.
      </p>
      <p className="text-sm">
        You can also import videos from the header menu.
      </p>
    </div>
  );
}

export function VideoListPage({ storage }: { storage: CaptionStorage }) {
  const [entries] = videoIndexStore.useValue("entries");
  const sync = useVideoListSync(storage);
  return (
    <>
      <WebAppHeader
        homeHref="/"
        decksHref="/decks"
        storage={storage}
        authenticated
      />
      <main className="flex-1 overflow-auto">
        <BookmarksPage
          entries={entries}
          videoHref={(id) => `/videos/${id}`}
          sync={sync}
          emptyState={<WebAppEmptyState />}
        />
      </main>
    </>
  );
}
