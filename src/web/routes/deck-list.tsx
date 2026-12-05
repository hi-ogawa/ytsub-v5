import { DecksPage } from "../../components/decks-page.tsx";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckListPage() {
  return (
    <>
      <WebAppHeader homeHref="/" decksHref="/decks" authenticated />
      <main className="flex-1 overflow-auto">
        <DecksPage
          deckHref={(deckId) => `/decks/${deckId}`}
          reviewHref={(deckId) => `/decks/${deckId}/review`}
        />
      </main>
    </>
  );
}
