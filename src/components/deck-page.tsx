import { useMutation, useQuery } from "@tanstack/react-query";
import { Pencil, Play } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { PreviewableOrpc } from "../lib/rpc-client.ts";
import {
  type DeckOptions,
  formatRetentionPercent,
  formatSteps,
  getTodayRange,
} from "../lib/scheduling.ts";
import { DeckForm } from "./deck-form.tsx";
import { ReviewCountsView } from "./review-counts.tsx";

/** A deck's counts and options, with the form that edits or deletes the deck */
export function DeckPage({
  orpc,
  deckId,
  decksHref,
  reviewHref,
}: {
  orpc: PreviewableOrpc;
  deckId: string;
  decksHref: string;
  reviewHref: string;
}) {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const deckQuery = useQuery(
    orpc.decks.getDeck.queryOptions({
      input: { id: deckId, dayRange: getTodayRange() },
    }),
  );

  const updateMutation = useMutation(
    orpc.decks.updateDeck.mutationOptions({
      onSuccess: async () => {
        await deckQuery.refetch();
        setIsEditing(false);
      },
    }),
  );
  const deleteMutation = useMutation(
    orpc.decks.deleteDeck.mutationOptions({
      onSuccess: async () => {
        // Replaced, so going back doesn't open the deleted deck
        await navigate(decksHref, { replace: true });
      },
    }),
  );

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
          <div className="mb-3 flex items-center gap-3">
            <h1 className="min-w-0 flex-1 text-2xl font-bold wrap-break-word">
              {deck.name}
            </h1>
            <ReviewCountsView counts={deck.counts} />
            <Link
              to={reviewHref}
              className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              <Play className="size-3.5" />
              Review
            </Link>
          </div>
          <div className="rounded-md border border-border p-3">
            {isEditing ? (
              <DeckForm
                deck={deck}
                isPending={updateMutation.isPending || deleteMutation.isPending}
                onSave={(edited) => updateMutation.mutate(edited)}
                onCancel={() => setIsEditing(false)}
                onDelete={() => onDelete(deck.name)}
              />
            ) : (
              <div className="flex items-start gap-3">
                <DeckOptionsView options={deck.options} />
                <button
                  title="Edit deck"
                  className="-m-1 rounded p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setIsEditing(true)}
                >
                  <Pencil className="size-4" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function DeckOptionsView({ options }: { options: DeckOptions }) {
  const items = [
    { label: "New per day", value: options.newPerDay },
    { label: "Reviews per day", value: options.reviewsPerDay },
    {
      label: "Retention",
      value: `${formatRetentionPercent(options.desiredRetention)}%`,
    },
    {
      label: "Learning steps",
      value: formatSteps(options.learningSteps) || "None",
    },
    {
      label: "Relearning steps",
      value: formatSteps(options.relearningSteps) || "None",
    },
  ];
  return (
    <dl className="grid flex-1 grid-cols-3 gap-x-3 gap-y-2 text-sm sm:grid-cols-5">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
