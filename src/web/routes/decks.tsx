import { useParams } from "react-router";
import { DecksPage } from "../../components/decks-page.tsx";
import { ReviewPage } from "../../components/review-page.tsx";
import { apiReviewSource } from "../../lib/api-review-source.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { WebAppHeader } from "./root.tsx";

export function DecksRoute({ storage }: { storage: CaptionStorage }) {
  return (
    <>
      <WebAppHeader
        homeHref="/"
        decksHref="/decks"
        storage={storage}
        authenticated
      />
      <main className="flex-1 overflow-auto">
        <DecksPage
          source={apiReviewSource}
          reviewHref={(deckId) => `/decks/${deckId}/review`}
        />
      </main>
    </>
  );
}

export function ReviewRoute({ storage }: { storage: CaptionStorage }) {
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
