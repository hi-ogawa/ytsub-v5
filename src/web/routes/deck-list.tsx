import { DecksPage } from "../../components/decks-page.tsx";
import type { Orpc } from "../../lib/rpc-client.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckListPage({ orpc }: { orpc: Orpc }) {
  return (
    <>
      <WebAppHeader orpc={orpc} homeHref="/" decksHref="/decks" authenticated />
      <main className="flex-1 overflow-auto">
        <DecksPage
          orpc={orpc}
          deckHref={(deckId) => `/decks/${deckId}`}
          reviewHref={(deckId) => `/decks/${deckId}/review`}
        />
      </main>
    </>
  );
}
