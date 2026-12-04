import { Link, useParams } from "react-router";
import { DeckPage } from "../../components/deck-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { getDayRange } from "../../lib/scheduling.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckDetailsPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();

  return (
    <>
      <WebAppHeader
        homeHref="/"
        decksHref="/decks"
        storage={storage}
        authenticated
        breadcrumb={
          <Link
            to="/decks"
            className="truncate text-muted-foreground hover:text-foreground"
          >
            Decks
          </Link>
        }
      />
      <main className="flex-1 overflow-auto">
        <DeckPage
          source={{
            listDecks: () =>
              orpc.decks.listDecks.call({ dayRange: getDayRange(new Date()) }),
            getDeck: ({ id }) => orpc.decks.getDeck.call({ id }),
            updateDeck: (deck) => orpc.decks.updateDeck.call(deck),
            deleteDeck: ({ id }) => orpc.decks.deleteDeck.call({ id }),
          }}
          deckId={deckId!}
          decksHref="/decks"
          reviewHref={`/decks/${deckId}/review`}
          statsHref={`/decks/${deckId}/stats`}
        />
      </main>
    </>
  );
}
