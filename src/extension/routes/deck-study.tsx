import { useParams } from "react-router";
import { StudyPage } from "../../components/study-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";
import { createFramedPlayerMount } from "../lib/framed-player.ts";

export function DeckStudyPage({
  storage,
  serverUrl,
}: {
  storage: CaptionStorage;
  serverUrl: string;
}) {
  const { deckId } = useParams<"deckId">();

  return (
    <StudyPage
      source={serverDeckSource}
      storage={storage}
      mountPlayer={createFramedPlayerMount(serverUrl)}
      deckId={deckId!}
      decksHref="/decks"
      // The video list pulls a video that isn't in the extension
      videoListHref="/"
      videoHref={() => "/"}
      viewerHref={(youtubeId, time) =>
        `https://www.youtube.com/watch?v=${youtubeId}&t=${Math.floor(time)}s`
      }
      renderHeader={(parts) => (
        <ExtensionAppHeader serverUrl={serverUrl} {...parts} />
      )}
    />
  );
}
