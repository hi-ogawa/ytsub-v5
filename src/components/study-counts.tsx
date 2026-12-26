import type { StudyCounts } from "../lib/scheduling.ts";

// Anki's colors for the three queues
const QUEUES = [
  { key: "new", label: "New", className: "text-blue-500" },
  { key: "learning", label: "Learning", className: "text-red-500" },
  { key: "review", label: "Review", className: "text-green-500" },
] as const;

/**
 * Cards left today in each queue, with the current card's queue underlined.
 * A zero is muted.
 */
export function StudyCountsView({
  counts,
  current,
}: {
  counts: StudyCounts;
  current?: keyof StudyCounts;
}) {
  return (
    <span
      data-testid="study-counts"
      className="flex items-center gap-2.5 font-medium tabular-nums"
    >
      {QUEUES.map((queue) => (
        <span
          key={queue.key}
          title={queue.label}
          aria-label={`${queue.label} ${counts[queue.key]}`}
          className={[
            "border-b-2",
            counts[queue.key] ? queue.className : "text-muted-foreground",
            queue.key === current ? "border-current" : "border-transparent",
          ].join(" ")}
        >
          {counts[queue.key]}
        </span>
      ))}
    </span>
  );
}

/**
 * The same counts with each queue named, which teaches what the bare colored
 * numbers elsewhere mean
 */
export function LabelledStudyCounts({ counts }: { counts: StudyCounts }) {
  return (
    <p className="text-sm text-muted-foreground tabular-nums">
      <span className="font-medium text-foreground">Today:</span>{" "}
      {QUEUES.map((queue, index) => (
        <span key={queue.key}>
          {index > 0 && " · "}
          <b className={counts[queue.key] ? queue.className : undefined}>
            {counts[queue.key]}
          </b>{" "}
          {queue.label.toLowerCase()}
        </span>
      ))}
    </p>
  );
}
