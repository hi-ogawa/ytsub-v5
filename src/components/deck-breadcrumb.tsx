import { Link } from "react-router";
import { BreadcrumbSeparator } from "./breadcrumb-separator.tsx";

/**
 * The header path to a page under a deck, where a long deck name truncates.
 * The deck's part appears once its name has loaded.
 */
export function DeckBreadcrumb({
  deckName,
  decksHref,
  deckHref,
}: {
  deckName?: string;
  decksHref: string;
  deckHref: string;
}) {
  return (
    <>
      <Link
        to={decksHref}
        className="text-muted-foreground hover:text-foreground"
      >
        Decks
      </Link>
      {deckName && (
        <>
          <BreadcrumbSeparator />
          <Link
            to={deckHref}
            className="truncate text-muted-foreground hover:text-foreground"
          >
            {deckName}
          </Link>
        </>
      )}
    </>
  );
}
