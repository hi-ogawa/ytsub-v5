import { useQuery } from "@tanstack/react-query";
import { LogIn } from "lucide-react";
import { Link } from "react-router";
import { useVideoListSync } from "../../components/use-video-list-sync.ts";
import { VideoList } from "../../components/video-list.tsx";
import {
  type CaptionStorage,
  videoIndexStore,
} from "../../lib/caption-storage.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";
import { chromeStorage } from "../lib/chrome-storage.ts";

export function VideoListPage({
  storage,
  serverUrl,
}: {
  storage: CaptionStorage;
  serverUrl: string;
}) {
  const [entries] = videoIndexStore.useValue("entries");
  const usernameQuery = useQuery(
    chromeStorage.queryOptions<string>("username"),
  );
  const sync = useVideoListSync(storage);

  return (
    <>
      <ExtensionAppHeader
        serverUrl={serverUrl}
        status={
          sync.authenticated === undefined ? undefined : sync.authenticated ? (
            usernameQuery.data && (
              <span
                data-testid="auth-username"
                className="text-xs text-muted-foreground"
              >
                {usernameQuery.data}
              </span>
            )
          ) : (
            <Link
              to="/login"
              data-testid="sign-in"
              className="flex items-center gap-1 rounded px-2 py-1 text-sm text-muted-foreground hover:bg-muted"
            >
              <LogIn className="size-3" />
              Sign in to sync
            </Link>
          )
        }
      />
      <main className="flex-1 overflow-auto">
        <VideoList
          entries={entries}
          videoHref={(id) => `https://www.youtube.com/watch?v=${id}`}
          sync={sync}
          emptyState={
            <p className="text-sm text-muted-foreground">
              No videos yet. Open a YouTube video and create bookmarks to see
              them here.
            </p>
          }
        />
      </main>
    </>
  );
}
