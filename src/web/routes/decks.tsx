import { useParams } from "react-router";
import { DecksPage } from "../../components/decks-page.tsx";
import { ReviewPage } from "../../components/review-page.tsx";
import { apiReviewSource } from "../../lib/api-review-source.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { AppHeader } from "./root.tsx";

export function DecksRoute() {
  return (
    <DecksPage
      source={apiReviewSource}
      reviewHref={(deckId) => `/decks/${deckId}/review`}
    />
  );
}

/**
 * Lays out its own height with the app's header, which shows the deck and the
 * counts, so a phone keeps the card and its bars in view.
 */
export function ReviewRoute({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <div className="h-dvh">
      <ReviewPage
        source={apiReviewSource}
        storage={storage}
        deckId={deckId!}
        decksHref="/decks"
        viewerHref={(youtubeId, time) =>
          `/videos/${youtubeId}?t=${Math.floor(time)}`
        }
        renderHeader={({ breadcrumb, status }) => (
          <AppHeader
            homeHref="/"
            decksHref="/decks"
            storage={storage}
            authenticated
            breadcrumb={breadcrumb}
          >
            {status}
          </AppHeader>
        )}
      />
    </div>
  );
}
