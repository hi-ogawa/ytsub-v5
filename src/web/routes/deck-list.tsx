import { DecksPage } from "../../components/decks-page.tsx";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckListPage() {
  return (
    <>
      <WebAppHeader homeHref="/" decksHref="/decks" authenticated />
      <main className="flex-1 overflow-auto">
        <DecksPage
          source={serverDeckSource}
          deckHref={(deckId) => `/decks/${deckId}`}
          studyHref={(deckId) => `/decks/${deckId}/study`}
        />
      </main>
    </>
  );
}
