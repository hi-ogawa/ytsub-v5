import { DecksPage } from "../../components/decks-page.tsx";
import { apiReviewSource } from "../../lib/api-review-source.ts";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckListPage({ storage }: { storage: CaptionStorage }) {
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
