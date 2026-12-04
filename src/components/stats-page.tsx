import { useQuery } from "@tanstack/react-query";
import {
  type CardStats,
  getDayRange,
  type ReviewStats,
  type StatsSource,
} from "../lib/scheduling.ts";
import { DayBarChart } from "./day-bar-chart.tsx";
import { formatRetentionPercent } from "./deck-form.tsx";
import { useDeckQuery } from "./use-deck-query.ts";

/** A deck's cards by state, the days they come due, and its recent reviews */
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
  const reviewStatsQuery = useQuery({
    queryKey: ["review", "review-stats", deckId],
    queryFn: async () => {
      const dayRange = getDayRange(new Date());
      const stats = await source.getReviewStats({ id: deckId, dayRange });
      return { stats, today: new Date(dayRange.start) };
    },
    retry: false,
  });
  const deckQuery = useDeckQuery({ source, deckId });
  const cardStats = cardStatsQuery.data;
  const reviewStats = reviewStatsQuery.data;
  const deck = deckQuery.data;
  const error =
    cardStatsQuery.error ?? reviewStatsQuery.error ?? deckQuery.error;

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
      {reviewStats && deck && (
        <div>
          <ReviewChart
            days={reviewStats.stats.days}
            today={reviewStats.today}
          />
          <Retention
            retention={reviewStats.stats.retention}
            desiredRetention={deck.options.desiredRetention}
          />
        </div>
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

function ReviewChart({
  days,
  today,
}: {
  days: ReviewStats["days"];
  today: Date;
}) {
  const totals = days.map((day) => day.review + day.new + day.learning);
  return (
    <DayBarChart
      title={`Last ${days.length} days`}
      today={today}
      firstOffset={1 - days.length}
      segments={[
        { label: "Review", className: "bg-green-600" },
        { label: "New", className: "bg-blue-500" },
        { label: "Learning", className: "bg-red-500" },
      ]}
      days={days.map((day) => [day.review, day.new, day.learning])}
      summary={
        <>
          About{" "}
          <b className="text-foreground">
            {Math.round(sum(totals) / days.length)}
          </b>{" "}
          reviews a day, on{" "}
          <b className="text-foreground">
            {totals.filter((total) => total > 0).length}
          </b>{" "}
          of {days.length} days
        </>
      }
    />
  );
}

function Retention({
  retention: { remembered, total },
  desiredRetention,
}: {
  retention: ReviewStats["retention"];
  desiredRetention: number;
}) {
  return (
    <div className="mt-4 text-sm text-muted-foreground">
      <p>
        <span className="font-medium text-foreground">Retention</span>{" "}
        <b className="text-foreground">
          {total === 0 ? "–" : `${Math.round((remembered / total) * 100)}%`}
        </b>
        , target {formatRetentionPercent(desiredRetention)}%
      </p>
      <p>
        {total === 0
          ? "No reviews on cards in review yet"
          : `Remembered in ${remembered.toLocaleString("en")} of ${total.toLocaleString("en")} reviews`}
      </p>
    </div>
  );
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}
