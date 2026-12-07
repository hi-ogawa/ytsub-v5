import { useParams } from "react-router";
import { StudyPage } from "../../components/study-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";
import { mountFramedPlayer } from "../lib/framed-player.ts";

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
      mountPlayer={mountFramedPlayer}
      deckId={deckId!}
      decksHref="/decks"
      videoListHref="/"
      // The caption panel on the video's page pulls it from the server
      videoHref={(youtubeId) => `https://www.youtube.com/watch?v=${youtubeId}`}
      viewerHref={(youtubeId, time) =>
        `https://www.youtube.com/watch?v=${youtubeId}&t=${Math.floor(time)}s`
      }
      renderHeader={(parts) => (
        <ExtensionAppHeader serverUrl={serverUrl} {...parts} />
      )}
    />
  );
}
