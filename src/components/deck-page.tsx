import { useMutation, useQuery } from "@tanstack/react-query";
import { ChartColumn, Pencil, Play } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  type DeckOptions,
  type DeckSource,
  formatRetentionPercent,
  formatLearningSteps,
  REVIEW_CARD_ORDER_LABELS,
  NEW_CARD_ORDER_LABELS,
} from "../lib/scheduling.ts";
import { createQueryUtils } from "../utils/query-utils.ts";
import { DeckForm } from "./deck-form.tsx";

/** A deck's options, with the form that edits or deletes the deck */
export function DeckPage({
  source,
  deckId,
  decksHref,
  studyHref,
  statsHref,
}: {
  source: Pick<DeckSource, "getDeck" | "updateDeck" | "deleteDeck">;
  deckId: string;
  decksHref: string;
  studyHref: string;
  statsHref: string;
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
          <div className="mb-3 flex items-center gap-3">
            <h1 className="min-w-0 flex-1 text-2xl font-bold wrap-break-word">
              {deck.name}
            </h1>
            <Link
              to={statsHref}
              className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
            >
              <ChartColumn className="size-3.5" />
              Stats
            </Link>
            <Link
              to={studyHref}
              className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              <Play className="size-3.5" />
              Study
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
      value: formatLearningSteps(options.learningSteps) || "None",
    },
    {
      label: "Relearning steps",
      value: formatLearningSteps(options.relearningSteps) || "None",
    },
    {
      label: "Review order",
      value: REVIEW_CARD_ORDER_LABELS[options.reviewCardOrder],
    },
    {
      label: "New card order",
      value: NEW_CARD_ORDER_LABELS[options.newCardOrder],
    },
  ];
  return (
    <dl className="grid flex-1 grid-cols-3 gap-x-3 gap-y-2 text-sm">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
