import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Layers, Loader2 } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router";
import type { ReviewSource } from "../lib/scheduling.ts";
import { ReviewCountsView } from "./review-counts.tsx";
import { loadYoutubeIframeApi } from "./youtube-player.tsx";

export function DecksPage({
  source,
  reviewHref,
}: {
  source: Pick<ReviewSource, "listDecks">;
  reviewHref: (deckId: string) => string;
}) {
  // Reviews change the counts, so coming back to the list refetches them.
  const decksQuery = useQuery({
    queryKey: ["review", "decks"],
    queryFn: () => source.listDecks(),
    staleTime: 0,
  });

  // A phone takes seconds to load the YouTube API, so it starts before a
  // review opens
  useEffect(() => {
    loadYoutubeIframeApi();
  }, []);

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <div className="mb-2 flex items-center gap-2">
        <h1 className="text-2xl font-bold">Decks</h1>
        {decksQuery.isPending && (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        )}
      </div>
      {decksQuery.error && (
        <p className="text-sm text-destructive">{String(decksQuery.error)}</p>
      )}
      {decksQuery.data?.items.length === 0 && (
        <p className="text-sm text-muted-foreground">No decks yet</p>
      )}
      <div className="flex flex-col gap-2">
        {decksQuery.data?.items.map((deck) => (
          <Link
            key={deck.id}
            to={reviewHref(deck.id)}
            className="flex items-center gap-3 rounded-md border border-border px-3 py-3 hover:bg-muted"
          >
            <Layers className="size-5 text-muted-foreground" />
            <span className="flex-1 font-medium">{deck.name}</span>
            <ReviewCountsView counts={deck.counts} />
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}
