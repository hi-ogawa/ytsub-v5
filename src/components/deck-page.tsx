import { useMutation, useQuery } from "@tanstack/react-query";
import { Play, Settings } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { DeckSource } from "../lib/scheduling.ts";
import { createQueryUtils } from "../utils/query-utils.ts";
import { DeckForm } from "./deck-form.tsx";
import { DeckStatsView } from "./deck-stats-view.tsx";
import { LabelledStudyCounts } from "./study-counts.tsx";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog.tsx";

/** A deck's counts for today and its stats, with a dialog that edits or deletes the deck */
export function DeckPage({
  source,
  deckId,
  decksHref,
  studyHref,
}: {
  source: Pick<
    DeckSource,
    "getDeck" | "updateDeck" | "deleteDeck" | "getStats"
  >;
  deckId: string;
  decksHref: string;
  studyHref: string;
}) {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const queries = createQueryUtils(source);
  const deckQuery = useQuery(queries.getDeck.queryOptions({ id: deckId }));

  const updateMutation = useMutation({
    ...queries.updateDeck.mutationOptions(),
    onSuccess: async () => {
      await deckQuery.refetch();
      setIsEditing(false);
    },
  });
  const deleteMutation = useMutation({
    ...queries.deleteDeck.mutationOptions(),
    onSuccess: async () => {
      // Replaced, so going back doesn't open the deleted deck
      await navigate(decksHref, { replace: true });
    },
  });

  const { data: deck, error } = deckQuery;

  function onDelete(name: string) {
    if (
      window.confirm(
        `Delete "${name}"?\n\nIts cards and their review history are deleted for good. The bookmarks stay.`,
      )
    ) {
      deleteMutation.mutate({ id: deckId });
    }
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      {error && <p className="text-sm text-destructive">{String(error)}</p>}
      {!deck && !error && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {deck && (
        <>
          <div className="mb-1 flex items-center gap-2">
            <h1 className="min-w-0 flex-1 text-2xl font-bold wrap-break-word">
              {deck.name}
            </h1>
            <button
              title="Edit deck"
              aria-label="Edit deck"
              className="rounded-md border border-border p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setIsEditing(true)}
            >
              <Settings className="size-4" />
            </button>
            <Link
              to={studyHref}
              className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              <Play className="size-3.5" />
              Study
            </Link>
          </div>
          <LabelledStudyCounts counts={deck.counts} />
          <div className="mt-8">
            <DeckStatsView
              source={source}
              deckId={deckId}
              desiredRetention={deck.options.desiredRetention}
            />
          </div>
          <Dialog open={isEditing} onOpenChange={setIsEditing}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
              <DialogTitle>Edit deck</DialogTitle>
              <DeckForm
                deck={deck}
                isPending={updateMutation.isPending || deleteMutation.isPending}
                onSave={(edited) => updateMutation.mutate(edited)}
                onCancel={() => setIsEditing(false)}
                onDelete={() => onDelete(deck.name)}
              />
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
