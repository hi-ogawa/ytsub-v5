import { useParams } from "react-router";
import { ReviewPage } from "../../components/review-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { getDayRange } from "../../lib/scheduling.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckReviewPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <ReviewPage
      source={{
        listDecks: () =>
          orpc.decks.listDecks.call({ dayRange: getDayRange(new Date()) }),
        getQueue: ({ deckId }) =>
          orpc.cards.getQueue.call({
            deckId,
            dayRange: getDayRange(new Date()),
          }),
        reviewCard: ({ id, rating }) =>
          orpc.cards.reviewCard.call({
            id,
            rating,
            dayRange: getDayRange(new Date()),
          }),
        undoReview: ({ id }) =>
          orpc.cards.undoReview.call({
            id,
            dayRange: getDayRange(new Date()),
          }),
      }}
      storage={storage}
      deckId={deckId!}
      decksHref="/decks"
      videoListHref="/"
      viewerHref={(youtubeId, time) =>
        `/videos/${youtubeId}?t=${Math.floor(time)}`
      }
      renderHeader={(parts) => (
        <WebAppHeader
          homeHref="/"
          decksHref="/decks"
          storage={storage}
          authenticated
          {...parts}
        />
      )}
    />
  );
}
