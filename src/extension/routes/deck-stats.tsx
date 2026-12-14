import { useParams } from "react-router";
import { StatsPage } from "../../components/stats-page.tsx";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";

export function DeckStatsPage({ serverUrl }: { serverUrl: string }) {
  const { deckId } = useParams<"deckId">();

  return (
    <StatsPage
      source={serverDeckSource}
      deckId={deckId!}
      decksHref="/decks"
      deckHref={`/decks/${deckId}`}
      renderHeader={(parts) => (
        <ExtensionAppHeader serverUrl={serverUrl} {...parts} />
      )}
    />
  );
}
