import { useParams } from "react-router";
import { StudyPage } from "../../components/study-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { getTodayRange } from "../../lib/scheduling.ts";
import { mountYouTubePlayer } from "../../lib/youtube-iframe-api.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckStudyPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <StudyPage
      source={{
        getStudyQueue: ({ deckId }) =>
          orpc.cards.getStudyQueue.call({
            deckId,
            dayRange: getTodayRange(),
          }),
        rateCard: ({ id, rating }) =>
          orpc.cards.rateCard.call({
            id,
            rating,
            dayRange: getTodayRange(),
          }),
        undoRating: ({ id }) =>
          orpc.cards.undoRating.call({
            id,
            dayRange: getTodayRange(),
          }),
      }}
      storage={storage}
      mountPlayer={mountYouTubePlayer}
      deckId={deckId!}
      decksHref="/decks"
      videoListHref="/"
      videoHref={(youtubeId) => `/videos/${youtubeId}`}
      viewerHref={(youtubeId, time) =>
        `/videos/${youtubeId}?t=${Math.floor(time)}`
      }
      renderHeader={(parts) => (
        <WebAppHeader decksHref="/decks" authenticated {...parts} />
      )}
    />
  );
}
