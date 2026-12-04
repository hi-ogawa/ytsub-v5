import { Link } from "react-router";
import type { DeckSource } from "../lib/scheduling.ts";
import { BreadcrumbSeparator } from "./breadcrumb-separator.tsx";
import { useDeckQuery } from "./use-deck-query.ts";

/** The header path to a page under a deck, where a long deck name truncates */
export function DeckBreadcrumb({
  source,
  deckId,
  decksHref,
  deckHref,
}: {
  source: Pick<DeckSource, "getDeck">;
  deckId: string;
  decksHref: string;
  deckHref: string;
}) {
  const deckQuery = useDeckQuery({ source, deckId });
  return (
    <>
      <Link
        to={decksHref}
        className="text-muted-foreground hover:text-foreground"
      >
        Decks
      </Link>
      {deckQuery.data && (
        <>
          <BreadcrumbSeparator />
          <Link
            to={deckHref}
            className="truncate text-muted-foreground hover:text-foreground"
          >
            {deckQuery.data.name}
          </Link>
        </>
      )}
    </>
  );
}
