import { DecksPage } from "../../components/decks-page.tsx";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";

export function DeckListPage({ serverUrl }: { serverUrl: string }) {
  return (
    <>
      <ExtensionAppHeader serverUrl={serverUrl} />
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
