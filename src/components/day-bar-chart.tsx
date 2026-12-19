import { useState } from "react";
import { addCalendarDays } from "../utils/date.ts";
import { sum } from "../utils/math.ts";

interface Segment {
  label: string;
  /** The bar's background color */
  className: string;
  /** One per day, all segments the same length */
  values: number[];
}

/**
 * Bars for consecutive days, each stacked from `segments`. The line above the
 * bars shows the numbers of the day pointed at or tapped, where a finger
 * doesn't cover them, and the summary otherwise.
 */
export function DayBarChart({
  title,
  today,
  firstOffset,
  segments,
  unit,
  getUnitDetail,
  summary,
  note,
}: {
  title: string;
  today: Date;
  /** The first bar's day, counted from today */
  firstOffset: number;
  /** Bottom to top */
  segments: Segment[];
  /** What a bar counts, in the singular and the plural */
  unit: { one: string; other: string };
  /** Words after a day's unit, such as what its count covers */
  getUnitDetail?: (index: number) => string;
  summary: React.ReactNode;
  note?: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const bars = segments[0].values.map((_, i) => {
    const values = segments.map((segment) => segment.values[i]);
    return {
      index: i,
      offset: firstOffset + i,
      date: addCalendarDays(today, firstOffset + i),
      values,
      total: sum(values),
    };
  });
  const ticks = getTicks(Math.max(...bars.map((bar) => bar.total)));
  const top = ticks.at(-1)!;
  const selected =
    selectedIndex === undefined ? undefined : bars[selectedIndex];

  function formatBar(bar: (typeof bars)[number]) {
    const day =
      bar.offset === 0
        ? "today"
        : `on ${bar.date.toLocaleDateString("en", {
            weekday: "short",
            month: "short",
            day: "numeric",
          })}`;
    const unitDetail = getUnitDetail ? ` ${getUnitDetail(bar.index)}` : "";
    return `${bar.total === 1 ? unit.one : unit.other}${unitDetail} ${day}${formatBreakdown(bar.values)}`;
  }

  function formatBreakdown(values: number[]) {
    return segments.length === 1
      ? ""
      : ` (${segments.map((segment, i) => `${values[i]} ${segment.label.toLowerCase()}`).join(", ")})`;
  }

  return (
    <section aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p
        data-testid="chart-summary"
        className="min-h-5 text-sm text-muted-foreground tabular-nums"
      >
        {selected ? (
          <>
            <b className="text-foreground">{selected.total}</b>{" "}
            {formatBar(selected)}
          </>
        ) : (
          summary
        )}
      </p>
      {segments.length > 1 && (
        <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
          {segments.map((segment) => (
            <span key={segment.label} className="flex items-center gap-1.5">
              <span className={`size-2.5 rounded-xs ${segment.className}`} />
              {segment.label}
            </span>
          ))}
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <div className="relative h-40 w-6 flex-none text-xs text-muted-foreground tabular-nums sm:h-48">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 leading-none"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="relative h-40 sm:h-48"
            onMouseLeave={() => setSelectedIndex(undefined)}
            onBlur={() => setSelectedIndex(undefined)}
          >
            {ticks.map((tick) => (
              <div
                key={tick}
                className="absolute inset-x-0 border-t border-border"
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {bars.map((bar, i) => (
                <button
                  key={bar.offset}
                  type="button"
                  aria-label={`${bar.total} ${formatBar(bar)}`}
                  className={`flex min-w-0 flex-1 flex-col-reverse items-center px-px sm:px-1 ${i === selectedIndex ? "bg-muted" : ""}`}
                  onMouseEnter={() => setSelectedIndex(i)}
                  onFocus={() => setSelectedIndex(i)}
                  onClick={() => setSelectedIndex(i)}
                >
                  <BarStack segments={segments} values={bar.values} top={top} />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex text-xs text-muted-foreground">
            {bars.map((bar, i) => (
              <span key={bar.offset} className="relative h-4 min-w-0 flex-1">
                {bar.offset % 7 === 0 && (
                  <span
                    className={`absolute whitespace-nowrap ${
                      bar.offset !== 0
                        ? "left-1/2 -translate-x-1/2"
                        : i === 0
                          ? "left-0"
                          : "right-0"
                    }`}
                  >
                    {bar.offset === 0
                      ? "Today"
                      : bar.date.toLocaleDateString("en", {
                          month: "short",
                          day: "numeric",
                        })}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

/** One day's segments, with a gap above each but the last */
function BarStack({
  segments,
  values,
  top,
}: {
  segments: Segment[];
  values: number[];
  top: number;
}) {
  const shown = segments
    .map((segment, i) => ({ ...segment, value: values[i] }))
    .filter((segment) => segment.value > 0);
  return shown.map((segment, i) => {
    const isLast = i === shown.length - 1;
    const gap = isLast ? 0 : 2;
    return (
      <span
        key={segment.label}
        className={`w-full max-w-6 flex-none ${segment.className}`}
        style={{
          // At least a visible line for a small value on a tall axis
          height: `max(2px, ${(segment.value / top) * 100}% - ${gap}px)`,
          marginTop: gap,
        }}
      />
    );
  });
}

/** Up to five round numbers from 0 to at least `highest` */
function getTicks(highest: number) {
  let step = 5;
  // 5, 10, 20, 50, 100, and so on
  for (let i = 0; step * 4 < highest; i++) {
    step *= i % 3 === 2 ? 2.5 : 2;
  }
  // An empty chart still has an axis
  const stepCount = Math.max(1, Math.ceil(highest / step));
  return Array.from({ length: stepCount + 1 }, (_, i) => i * step);
}
