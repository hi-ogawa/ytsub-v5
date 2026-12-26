import { useParams } from "react-router";
import { StatsPage } from "../../components/stats-page.tsx";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckStatsPage() {
  const { deckId } = useParams<"deckId">();

  return (
    <StatsPage
      source={serverDeckSource}
      deckId={deckId!}
      decksHref="/decks"
      deckHref={`/decks/${deckId}`}
      renderHeader={(parts) => (
        <WebAppHeader
          homeHref="/"
          decksHref="/decks"
          authenticated
          {...parts}
        />
      )}
    />
  );
}
