import { useQuery } from "@tanstack/react-query";
import type { DeckSource } from "../lib/scheduling.ts";

/** A deck's name and options, which a page and its header share */
export function useDeckQuery({
  source,
  deckId,
}: {
  source: Pick<DeckSource, "getDeck">;
  deckId: string;
}) {
  return useQuery({
    queryKey: ["review", "deck", deckId],
    queryFn: () => source.getDeck({ id: deckId }),
    retry: false,
  });
}
