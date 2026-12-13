import { useParams } from "react-router";
import { StudyPage } from "../../components/study-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { getTodayRange } from "../../lib/scheduling.ts";
import { useWebSync } from "../components/use-web-sync.ts";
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
        rateCard: (input) =>
          orpc.cards.rateCard.call({
            ...input,
            dayRange: getTodayRange(),
          }),
        undoRating: ({ id }) =>
          orpc.cards.undoRating.call({
            id,
            dayRange: getTodayRange(),
          }),
      }}
      storage={storage}
      useSync={({ youtubeId }) => useWebSync({ storage, youtubeId })}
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
