import { Trash2 } from "lucide-react";
import type { SubmitEvent } from "react";
import {
  type DeckEdit,
  formatRetentionPercent,
  formatLearningSteps,
  NEW_CARD_ORDER_LABELS,
  NEW_CARD_ORDERS,
  type NewCardOrder,
  parseLearningSteps,
  REVIEW_CARD_ORDER_LABELS,
  REVIEW_CARD_ORDERS,
  type ReviewCardOrder,
} from "../lib/scheduling.ts";

const INPUT_CLASS =
  "w-full rounded-md border border-input bg-background px-3 py-1.5 text-base sm:text-sm";

/** Steps the server takes, separated by spaces, or nothing for no steps */
const STEPS_PATTERN = String.raw`\s*(\d+(\.\d+)?[mhd](\s+\d+(\.\d+)?[mhd])*\s*)?`;

/** Edits a deck's name and options, and has the button that deletes the deck */
export function DeckForm({
  deck,
  isPending,
  onSave,
  onCancel,
  onDelete,
}: {
  deck: DeckEdit;
  isPending: boolean;
  onSave: (deck: DeckEdit) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const { options } = deck;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      id: deck.id,
      name: (form.get("name") as string).trim(),
      options: {
        newPerDay: Number(form.get("newPerDay")),
        reviewsPerDay: Number(form.get("reviewsPerDay")),
        learningSteps: parseLearningSteps(form.get("learningSteps") as string),
        relearningSteps: parseLearningSteps(
          form.get("relearningSteps") as string,
        ),
        desiredRetention: Number(form.get("retentionPercent")) / 100,
        reviewCardOrder: form.get("reviewCardOrder") as ReviewCardOrder,
        newCardOrder: form.get("newCardOrder") as NewCardOrder,
      },
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <DeckNameField defaultValue={deck.name} />
        </div>
        <Field label="New per day">
          <input
            name="newPerDay"
            type="number"
            min={0}
            required
            defaultValue={options.newPerDay}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label="Reviews per day">
          <input
            name="reviewsPerDay"
            type="number"
            min={0}
            required
            defaultValue={options.reviewsPerDay}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label="Learning steps" hint="Waits such as 1m 10m 1d">
          <StepsInput name="learningSteps" steps={options.learningSteps} />
        </Field>
        <Field label="Relearning steps" hint="After a forgotten card">
          <StepsInput name="relearningSteps" steps={options.relearningSteps} />
        </Field>
        <div className="col-span-2 sm:col-span-1">
          <Field
            label="Desired retention (%)"
            hint="70 to 99. Higher means more reviews"
          >
            <input
              name="retentionPercent"
              type="number"
              min={70}
              max={99}
              step="any"
              required
              defaultValue={formatRetentionPercent(options.desiredRetention)}
              className={INPUT_CLASS}
            />
          </Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Review order" hint="Of the reviews due on the same day">
            <select
              name="reviewCardOrder"
              defaultValue={options.reviewCardOrder}
              className={INPUT_CLASS}
            >
              {REVIEW_CARD_ORDERS.map((order) => (
                <option key={order} value={order}>
                  {REVIEW_CARD_ORDER_LABELS[order]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="New card order">
            <select
              name="newCardOrder"
              defaultValue={options.newCardOrder}
              className={INPUT_CLASS}
            >
              {NEW_CARD_ORDERS.map((order) => (
                <option key={order} value={order}>
                  {NEW_CARD_ORDER_LABELS[order]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          disabled={isPending}
          className="-ml-2 mr-auto flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-destructive hover:bg-destructive-subtle disabled:opacity-50"
          onClick={onDelete}
        >
          <Trash2 className="size-4" />
          Delete deck
        </button>
        <button
          type="button"
          disabled={isPending}
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
        >
          Save
        </button>
      </div>
    </form>
  );
}

/** A deck's name, submitted as `name` */
export function DeckNameField({ defaultValue }: { defaultValue?: string }) {
  return (
    <Field label="Name">
      <input
        name="name"
        required
        pattern=".*\S.*"
        title="A name that isn't only spaces"
        autoComplete="off"
        defaultValue={defaultValue}
        className={INPUT_CLASS}
      />
    </Field>
  );
}

function StepsInput({ name, steps }: { name: string; steps: string[] }) {
  return (
    <input
      name={name}
      pattern={STEPS_PATTERN}
      title="Numbers with m, h, or d, separated by spaces"
      autoComplete="off"
      autoCapitalize="none"
      defaultValue={formatLearningSteps(steps)}
      className={INPUT_CLASS}
    />
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label>
        <span className="mb-1 block text-sm font-medium">{label}</span>
        {children}
      </label>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
