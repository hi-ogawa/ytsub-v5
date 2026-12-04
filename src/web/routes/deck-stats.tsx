import { useParams } from "react-router";
import { DeckBreadcrumb } from "../../components/deck-breadcrumb.tsx";
import { StatsPage } from "../../components/stats-page.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { type DeckSource, getDayRange } from "../../lib/scheduling.ts";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function DeckStatsPage({ storage }: { storage: CaptionStorage }) {
  const { deckId } = useParams<"deckId">();
  const getDeck: DeckSource["getDeck"] = ({ id }) =>
    orpc.decks.getDeck.call({ id, dayRange: getDayRange(new Date()) });

  return (
    <>
      <WebAppHeader
        homeHref="/"
        decksHref="/decks"
        storage={storage}
        authenticated
        breadcrumb={
          <DeckBreadcrumb
            source={{ getDeck }}
            deckId={deckId!}
            decksHref="/decks"
            deckHref={`/decks/${deckId}`}
          />
        }
      />
      <main className="flex-1 overflow-auto">
        <StatsPage
          source={{
            getDeck,
            getCardStats: (input) => orpc.decks.getCardStats.call(input),
            getReviewStats: (input) => orpc.decks.getReviewStats.call(input),
          }}
          deckId={deckId!}
        />
      </main>
    </>
  );
}
