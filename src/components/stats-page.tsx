import { useQuery } from "@tanstack/react-query";
import {
  type CardStageType,
  type CardStats,
  formatRetentionPercent,
  getTodayRange,
  type ReviewStats,
  type StatsSource,
} from "../lib/scheduling.ts";
import {
  type ReviewChartView,
  statsPreferences,
} from "../lib/stats-preferences.ts";
import { sum } from "../utils/math.ts";
import { createQueryUtils } from "../utils/query-utils.ts";
import { DayBarChart } from "./day-bar-chart.tsx";
import { DeckBreadcrumb } from "./deck-breadcrumb.tsx";

/** A deck's cards by state, the days they come due, and its recent reviews */
export function StatsPage({
  source,
  deckId,
  decksHref,
  deckHref,
  renderHeader,
}: {
  source: StatsSource;
  deckId: string;
  decksHref: string;
  deckHref: string;
  /** The host app's header, given the deck's path for its breadcrumb slot */
  renderHeader: (parts: { breadcrumb: React.ReactNode }) => React.ReactNode;
}) {
  const queries = createQueryUtils(source);
  // The day is part of the key, so the charts' dates always match their data
  const dayRange = getTodayRange();
  const today = new Date(dayRange.start);
  const statsQuery = useQuery(
    queries.getStats.queryOptions({ id: deckId, dayRange }),
  );
  const deckQuery = useQuery(queries.getDeck.queryOptions({ id: deckId }));
  const stats = statsQuery.data;
  const deck = deckQuery.data;
  const error = statsQuery.error ?? deckQuery.error;
  const isLoaded = stats && deck;

  return (
    <>
      {renderHeader({
        breadcrumb: (
          <DeckBreadcrumb
            deckName={deck?.name}
            decksHref={decksHref}
            deckHref={deckHref}
          />
        ),
      })}
      <main className="flex-1 overflow-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-10 p-4 sm:p-8">
          <div className="-mb-4">
            <h1 className="text-2xl font-bold">Stats</h1>
            {error && (
              <p className="text-sm text-destructive">{String(error)}</p>
            )}
            {!isLoaded && !error && (
              <p className="text-sm text-muted-foreground">Loading…</p>
            )}
            {isLoaded && <CardTotal counts={stats.cards.counts} />}
          </div>
          {isLoaded && (
            <>
              <div>
                <DueChart due={stats.cards.due} today={today} />
                <DailyLoad dailyLoad={stats.cards.dailyLoad} />
              </div>
              <div>
                <ReviewChart days={stats.reviews.days} today={today} />
                <Retention
                  retention={stats.reviews.retention}
                  desiredRetention={deck.options.desiredRetention}
                />
              </div>
            </>
          )}
        </div>
      </main>
    </>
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
          <b className="text-foreground">{Math.round(nextWeekAverage)}</b> a day
          over the next week
        </>
      }
      note="Overdue cards count as today. Later days fill up as you study new cards and reviewed cards get rescheduled."
    />
  );
}

function DailyLoad({ dailyLoad }: { dailyLoad: CardStats["dailyLoad"] }) {
  const rounded = Math.round(dailyLoad);
  return (
    <div className="mt-4 text-sm text-muted-foreground">
      <p>
        <span className="font-medium text-foreground">Average load</span>{" "}
        <b className="text-foreground tabular-nums">{rounded}</b>{" "}
        {rounded === 1 ? "review" : "reviews"} a day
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
  const [view, setView] = statsPreferences.useValue("reviewChartView");
  const segments =
    view === "state"
      ? STAGE_SEGMENTS.map(({ stage, ...segment }) => ({
          ...segment,
          values: days.map((day) => sum(Object.values(day[stage]))),
        }))
      : RATING_SEGMENTS.map(({ rating, ...segment }) => ({
          ...segment,
          values: days.map(
            (day) =>
              day.new[rating] + day.learning[rating] + day.review[rating],
          ),
        }));
  const totals = days.map((_, i) =>
    sum(segments.map((segment) => segment.values[i])),
  );
  return (
    <DayBarChart
      title={`Last ${days.length} days`}
      today={today}
      firstOffset={1 - days.length}
      segments={segments}
      unit={{ one: "review", other: "reviews" }}
      summary={
        view === "state" ? (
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
        ) : (
          <>
            Again:{" "}
            <b className="text-foreground">
              {formatAgainRate({ days, stage: "new" })}
            </b>{" "}
            of new,{" "}
            <b className="text-foreground">
              {formatAgainRate({ days, stage: "review" })}
            </b>{" "}
            of reviews
          </>
        )
      }
      controls={<ReviewChartViewToggle view={view} onChange={setView} />}
    />
  );
}

/** Bottom to top */
const STAGE_SEGMENTS = [
  { label: "Review", className: "bg-green-600", stage: "review" },
  { label: "New", className: "bg-blue-500", stage: "new" },
  { label: "Learning", className: "bg-red-500", stage: "learning" },
] as const;

/**
 * Bottom to top, with Again on the baseline, where its band compares across
 * days. The colors leave out the stages' green, blue, and red, so a color
 * keeps one meaning across the toggle, and Good, the bulk, stays neutral.
 */
const RATING_SEGMENTS = [
  { label: "Again", className: "bg-orange-600", rating: "again" },
  { label: "Hard", className: "bg-amber-500", rating: "hard" },
  { label: "Good", className: "bg-zinc-400", rating: "good" },
  { label: "Easy", className: "bg-violet-500", rating: "easy" },
] as const;

/** The share of a stage's reviews rated Again */
function formatAgainRate({
  days,
  stage,
}: {
  days: ReviewStats["days"];
  stage: CardStageType;
}) {
  const again = sum(days.map((day) => day[stage].again));
  const total = sum(days.map((day) => sum(Object.values(day[stage]))));
  return total === 0 ? "–" : `${Math.round((again / total) * 100)}%`;
}

function ReviewChartViewToggle({
  view,
  onChange,
}: {
  view: ReviewChartView;
  onChange: (view: ReviewChartView) => void;
}) {
  const options = [
    { value: "state", label: "State" },
    { value: "rating", label: "Rating" },
  ] as const;
  return (
    <div
      role="group"
      aria-label="Count reviews by"
      className="flex rounded-md border border-border p-0.5 text-xs"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={view === option.value}
          className={`rounded px-2 py-1 ${view === option.value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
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
