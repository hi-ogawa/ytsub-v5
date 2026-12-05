import { Link, useParams } from "react-router";
import { DeckPage } from "../../components/deck-page.tsx";
import type { Orpc } from "../../lib/rpc-client.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckDetailsPage({ orpc }: { orpc: Orpc }) {
  const { deckId } = useParams<"deckId">();

  return (
    <>
      <WebAppHeader
        orpc={orpc}
        homeHref="/"
        decksHref="/decks"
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
          orpc={orpc}
          deckId={deckId!}
          decksHref="/decks"
          reviewHref={`/decks/${deckId}/review`}
        />
      </main>
    </>
  );
}
