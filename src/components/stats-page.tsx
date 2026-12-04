import { useQuery } from "@tanstack/react-query";
import {
  type CardStats,
  getDayRange,
  type StatsSource,
} from "../lib/scheduling.ts";
import { DayBarChart } from "./day-bar-chart.tsx";

/** A deck's cards by state and the days they come due */
export function StatsPage({
  source,
  deckId,
}: {
  source: StatsSource;
  deckId: string;
}) {
  const cardStatsQuery = useQuery({
    queryKey: ["review", "card-stats", deckId],
    queryFn: async () => {
      const dayRange = getDayRange(new Date());
      const stats = await source.getCardStats({ id: deckId, dayRange });
      // With the day it was counted for, which a page left open can outlast
      return { stats, today: new Date(dayRange.start) };
    },
    retry: false,
  });
  const cardStats = cardStatsQuery.data;
  const error = cardStatsQuery.error;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 p-4 sm:p-8">
      <div className="-mb-4">
        <h1 className="text-2xl font-bold">Stats</h1>
        {error && <p className="text-sm text-destructive">{String(error)}</p>}
        {!cardStats && !error && (
          <p className="text-sm text-muted-foreground">Loading…</p>
        )}
        {cardStats && <CardTotal counts={cardStats.stats.counts} />}
      </div>
      {cardStats && (
        <DueChart due={cardStats.stats.due} today={cardStats.today} />
      )}
    </div>
  );
}

function CardTotal({ counts }: { counts: CardStats["counts"] }) {
  const total = counts.new + counts.learning + counts.review;
  return (
    <p className="mt-1 text-sm text-muted-foreground tabular-nums">
      <b className="text-foreground">
        {total} {total === 1 ? "card" : "cards"}
      </b>
      : {counts.new} new, {counts.learning} learning, {counts.review} review
    </p>
  );
}

function DueChart({ due, today }: { due: number[]; today: Date }) {
  const nextWeekAverage = sum(due.slice(1, 8)) / 7;
  return (
    <DayBarChart
      title={`Due in the next ${due.length} days`}
      today={today}
      firstOffset={0}
      segments={[{ label: "Due", className: "bg-green-600" }]}
      days={due.map((value) => [value])}
      summary={
        <>
          <b className="text-foreground">{due[0]}</b> today, then about{" "}
          <b className="text-foreground">{Math.round(nextWeekAverage)}</b> a day
          over the next week
        </>
      }
      note="Overdue cards count as today. New cards and repeat reviews aren't included, so later days will fill up."
    />
  );
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}
