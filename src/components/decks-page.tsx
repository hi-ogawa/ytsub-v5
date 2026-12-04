import { useMutation, useQuery } from "@tanstack/react-query";
import { Layers, Loader2, Plus, Settings } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { DeckSource, DeckSummary } from "../lib/scheduling.ts";
import { DeckNameField } from "./deck-form.tsx";
import { ReviewCountsView } from "./review-counts.tsx";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog.tsx";
import { loadYoutubeIframeApi } from "./youtube-player.tsx";

export function DecksPage({
  source,
  deckHref,
  reviewHref,
}: {
  source: Pick<DeckSource, "listDecks" | "createDeck">;
  deckHref: (deckId: string) => string;
  reviewHref: (deckId: string) => string;
}) {
  const navigate = useNavigate();
  const [showNewDeck, setShowNewDeck] = useState(false);
  // Reviews and deck edits change the list, so coming back loads it again
  // rather than showing the old one first.
  const decksQuery = useQuery({
    queryKey: ["decks"],
    queryFn: () => source.listDecks(),
    gcTime: 0,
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
        <div className="flex-1" />
        <button
          className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
          onClick={() => setShowNewDeck(true)}
        >
          <Plus className="size-4" />
          New deck
        </button>
      </div>
      {decksQuery.error && (
        <p className="text-sm text-destructive">{String(decksQuery.error)}</p>
      )}
      {decksQuery.data?.items.length === 0 && (
        <p className="text-sm text-muted-foreground">No decks yet</p>
      )}
      <div className="flex flex-col gap-2">
        {decksQuery.data?.items.map((deck) => (
          <DeckRow
            key={deck.id}
            deck={deck}
            deckHref={deckHref(deck.id)}
            reviewHref={reviewHref(deck.id)}
          />
        ))}
      </div>
      <NewDeckDialog
        source={source}
        open={showNewDeck}
        onOpenChange={setShowNewDeck}
        onCreated={(deckId) => navigate(deckHref(deckId))}
      />
    </div>
  );
}

function DeckRow({
  deck,
  deckHref,
  reviewHref,
}: {
  deck: DeckSummary;
  deckHref: string;
  reviewHref: string;
}) {
  return (
    <div className="flex rounded-md border border-border">
      <Link
        to={reviewHref}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-l-md px-3 py-3 hover:bg-muted"
      >
        <Layers className="size-5 flex-none text-muted-foreground" />
        <span className="flex-1 truncate font-medium">{deck.name}</span>
        <ReviewCountsView counts={deck.counts} />
      </Link>
      <Link
        to={deckHref}
        title="Manage deck"
        className="flex w-11 flex-none items-center justify-center rounded-r-md border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Settings className="size-4" />
      </Link>
    </div>
  );
}

function NewDeckDialog({
  source,
  open,
  onOpenChange,
  onCreated,
}: {
  source: Pick<DeckSource, "createDeck">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (deckId: string) => void;
}) {
  const createMutation = useMutation({
    mutationFn: (input: { name: string }) => source.createDeck(input),
    onSuccess: (deck) => onCreated(deck.id),
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createMutation.mutate({ name: (form.get("name") as string).trim() });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>New deck</DialogTitle>
        <form onSubmit={handleSubmit}>
          <DeckNameField />
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              Create
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
