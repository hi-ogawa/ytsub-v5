import { useParams } from "react-router";
import { ReviewPage } from "../../components/review-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { getTodayRange } from "../../lib/scheduling.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckReviewPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <ReviewPage
      source={{
        getQueue: ({ deckId }) =>
          orpc.cards.getQueue.call({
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
