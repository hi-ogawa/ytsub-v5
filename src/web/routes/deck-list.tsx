import { DecksPage } from "../../components/decks-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { getDayRange } from "../../lib/scheduling.ts";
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
          source={{
            listDecks: () =>
              orpc.decks.listDecks.call({ dayRange: getDayRange(new Date()) }),
            createDeck: ({ name }) => orpc.decks.createDeck.call({ name }),
          }}
          deckHref={(deckId) => `/decks/${deckId}`}
          reviewHref={(deckId) => `/decks/${deckId}/review`}
        />
      </main>
    </>
  );
}
