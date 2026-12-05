import { useParams } from "react-router";
import { StatsPage } from "../../components/stats-page.tsx";
import { orpc } from "../../lib/rpc-client.ts";
import { getTodayRange } from "../../lib/scheduling.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckStatsPage() {
  const { deckId } = useParams<"deckId">();

  return (
    <StatsPage
      source={{
        getDeck: ({ id }) =>
          orpc.decks.getDeck.call({ id, dayRange: getTodayRange() }),
        getStats: (input) => orpc.decks.getStats.call(input),
      }}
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
