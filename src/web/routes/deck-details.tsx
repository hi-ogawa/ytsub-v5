import { Link, useParams } from "react-router";
import { DeckPage } from "../../components/deck-page.tsx";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckDetailsPage() {
  const { deckId } = useParams<"deckId">();

  return (
    <>
      <WebAppHeader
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
          source={serverDeckSource}
          deckId={deckId!}
          decksHref="/decks"
          studyHref={`/decks/${deckId}/study`}
          statsHref={`/decks/${deckId}/stats`}
        />
      </main>
    </>
  );
}
