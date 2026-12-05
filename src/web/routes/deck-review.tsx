import { useParams } from "react-router";
import { ReviewPage } from "../../components/review-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import type { Orpc } from "../../lib/rpc-client.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckReviewPage({
  orpc,
  storage,
}: {
  orpc: Orpc;
  storage: CaptionStorage;
}) {
  const { deckId } = useParams<"deckId">();

  return (
    <ReviewPage
      orpc={orpc}
      storage={storage}
      deckId={deckId!}
      decksHref="/decks"
      videoListHref="/"
      videoHref={(youtubeId) => `/videos/${youtubeId}`}
      viewerHref={(youtubeId, time) =>
        `/videos/${youtubeId}?t=${Math.floor(time)}`
      }
      renderHeader={(parts) => (
        <WebAppHeader orpc={orpc} decksHref="/decks" authenticated {...parts} />
      )}
    />
  );
}
