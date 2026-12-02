import { useParams } from "react-router";
import { ReviewPage } from "../../components/review-page.tsx";
import { apiReviewSource } from "../../lib/api-review-source.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckReviewPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <ReviewPage
      source={apiReviewSource}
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
