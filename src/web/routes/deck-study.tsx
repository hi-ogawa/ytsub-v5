import { useParams } from "react-router";
import { StudyPage } from "../../components/study-page.tsx";
import { useServerSync } from "../../components/use-server-sync.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { mountYouTubePlayer } from "../../lib/youtube-iframe-api.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckStudyPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <StudyPage
      source={serverDeckSource}
      storage={storage}
      mountPlayer={mountYouTubePlayer}
      useSync={({ youtubeId }) => useServerSync({ storage, youtubeId })}
      deckId={deckId!}
      decksHref="/decks"
      videoListHref="/"
      viewerHref={(youtubeId, time) =>
        `/videos/${youtubeId}?t=${Math.floor(time)}`
      }
      renderHeader={(parts) => (
        <WebAppHeader decksHref="/decks" authenticated {...parts} />
      )}
    />
  );
}
