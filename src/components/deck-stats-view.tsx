import { useQuery } from "@tanstack/react-query";
import {
  type CardStats,
  type DeckSource,
  formatRetentionPercent,
  getTodayRange,
  type ReviewStats,
} from "../lib/scheduling.ts";
import { sum } from "../utils/math.ts";
import { createQueryUtils } from "../utils/query-utils.ts";
import { DayBarChart } from "./day-bar-chart.tsx";

/** A deck's cards by state, the days they come due, and its recent reviews */
export function DeckStatsView({
  source,
  deckId,
  desiredRetention,
}: {
  source: Pick<DeckSource, "getStats">;
  deckId: string;
  desiredRetention: number;
}) {
  // The day is part of the key, so the charts' dates always match their data
  const dayRange = getTodayRange();
  const today = new Date(dayRange.start);
  const statsQuery = useQuery(
    createQueryUtils(source).getStats.queryOptions({ id: deckId, dayRange }),
  );
  const { data: stats, error } = statsQuery;

  return (
    <div className="flex flex-col gap-10">
      <div className="-mb-4">
        <h2 className="text-xl font-bold">Stats</h2>
        {error && <p className="text-sm text-destructive">{String(error)}</p>}
        {!stats && !error && (
          <p className="text-sm text-muted-foreground">Loading…</p>
        )}
        {stats && <CardTotal counts={stats.cards.counts} />}
      </div>
      {stats && (
        <>
          <div>
            <DueChart due={stats.cards.due} today={today} />
            <DailyLoad dailyLoad={stats.cards.dailyLoad} />
          </div>
          <div>
            <ReviewChart days={stats.reviews.days} today={today} />
            <Retention
              retention={stats.reviews.retention}
              desiredRetention={desiredRetention}
            />
          </div>
        </>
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
      segments={[{ label: "Due", className: "bg-green-600", values: due }]}
      unit={{ one: "card", other: "cards" }}
      summary={
        <>
          <b className="text-foreground">{due[0]}</b>{" "}
          {due[0] === 1 ? "card" : "cards"} today, then about{" "}
          <b className="text-foreground">{nextWeekAverage.toFixed(1)}</b> a day
          over the next week
        </>
      }
      note="Overdue cards count as today. Later days fill up as you study new cards and reviewed cards get rescheduled."
    />
  );
}

function DailyLoad({ dailyLoad }: { dailyLoad: CardStats["dailyLoad"] }) {
  return (
    <div className="mt-4 text-sm text-muted-foreground">
      <p>
        <span className="font-medium text-foreground">Average load</span>{" "}
        <b className="text-foreground tabular-nums">{dailyLoad.toFixed(1)}</b>{" "}
        reviews a day
      </p>
      <p className="mt-1 text-xs">
        Each card in review counts once per interval, whatever day it comes due.
      </p>
    </div>
  );
}

function ReviewChart({
  days,
  today,
}: {
  days: ReviewStats["days"];
  today: Date;
}) {
  const totals = days.map((day) => day.new + day.learning + day.review);
  return (
    <DayBarChart
      title={`Last ${days.length} days`}
      today={today}
      firstOffset={1 - days.length}
      segments={[
        {
          label: "New",
          className: "bg-blue-500",
          values: days.map((day) => day.new),
        },
        {
          label: "Learning",
          className: "bg-red-500",
          values: days.map((day) => day.learning),
        },
        {
          label: "Review",
          className: "bg-green-600",
          values: days.map((day) => day.review),
        },
      ]}
      unit={{ one: "review", other: "reviews" }}
      summary={
        <>
          About{" "}
          <b className="text-foreground">
            {(sum(totals) / days.length).toFixed(1)}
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
          {total === 0 ? "–" : `${((remembered / total) * 100).toFixed(1)}%`}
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
