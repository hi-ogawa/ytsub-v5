import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  BarStack,
  CartesianGrid,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
  useActiveTooltipDataPoints,
  type BarShapeProps,
} from "recharts";
import { addCalendarDays } from "../utils/date.ts";
import { sum } from "../utils/math.ts";

interface Segment {
  label: string;
  /** A CSS color, such as a Tailwind theme variable */
  color: string;
}

interface Day {
  offset: number;
  date: Date;
  values: number[];
  total: number;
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
  days,
  summary,
  note,
}: {
  title: string;
  today: Date;
  /** The first bar's day, counted from today */
  firstOffset: number;
  /** Bottom to top */
  segments: Segment[];
  /** Each day's value per segment */
  days: number[][];
  summary: React.ReactNode;
  note?: string;
}) {
  const [selectedOffset, setSelectedOffset] = useState<number>();
  const bars: Day[] = days.map((values, i) => ({
    offset: firstOffset + i,
    date: addCalendarDays(today, firstOffset + i),
    values,
    total: sum(values),
  }));
  const selected = bars.find((bar) => bar.offset === selectedOffset);
  const ticks = getTicks(Math.max(...bars.map((bar) => bar.total)));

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
            <b className="text-foreground">
              {formatDay(selected)}: {selected.total}
            </b>
            {formatBreakdown(selected.values)}
          </>
        ) : (
          summary
        )}
      </p>
      {segments.length > 1 && (
        <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
          {segments.map((segment) => (
            <span key={segment.label} className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-xs"
                style={{ backgroundColor: segment.color }}
              />
              {segment.label}
            </span>
          ))}
        </div>
      )}
      <BarChart
        responsive
        data={bars}
        margin={{ top: 6, right: 0, bottom: 0, left: 0 }}
        barCategoryGap="12%"
        maxBarSize={24}
        // A pointer on a bar hits its day's background rather than a segment
        className="mt-4 h-46 w-full text-xs tabular-nums sm:h-54 [&_.recharts-bar-rectangle]:pointer-events-none"
      >
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <YAxis
          width={30}
          domain={[0, ticks.at(-1)!]}
          ticks={ticks}
          interval={0}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "var(--color-muted-foreground)" }}
        />
        <XAxis
          dataKey="offset"
          ticks={bars
            .filter((bar) => bar.offset % 7 === 0)
            .map((bar) => bar.offset)}
          interval={0}
          axisLine={false}
          tickLine={false}
          tick={(props) => (
            <DayTick
              key={props.payload.value}
              x={props.x}
              y={props.y}
              bar={bars.find((bar) => bar.offset === props.payload.value)!}
              isFirst={props.payload.value === firstOffset}
            />
          )}
        />
        <Tooltip
          content={() => null}
          cursor={{ fill: "var(--color-muted)", stroke: "none" }}
          isAnimationActive={false}
        />
        <BarStack radius={[3, 3, 0, 0]}>
          {segments.map((segment, i) => (
            <Bar
              key={segment.label}
              dataKey={(bar: Day) => bar.values[i]}
              fill={segment.color}
              isAnimationActive={false}
              // At least a visible line for a small value on a tall axis
              minPointSize={(value) => (value ? 2 : 0)}
              {...(i === 0 && {
                // A custom shape keeps days with no first segment, which
                // Recharts drops otherwise, so every day gets a background
                shape: (props: BarShapeProps) => <Rectangle {...props} />,
                background: (props: BarShapeProps) => {
                  const bar: Day = props.payload;
                  return (
                    <rect
                      key={bar.offset}
                      role="img"
                      aria-label={`${formatDay(bar)}: ${bar.total}${formatBreakdown(bar.values)}`}
                      x={props.x}
                      y={props.y}
                      width={props.width}
                      height={props.height}
                      fill="transparent"
                    />
                  );
                },
              })}
            />
          ))}
        </BarStack>
        <SelectionListener onChange={setSelectedOffset} />
      </BarChart>
      {note && (
        <p className="mt-2 max-w-[68ch] text-xs text-muted-foreground">
          {note}
        </p>
      )}
    </section>
  );
}

/** Reports the day the chart's tooltip is on, from pointing, tapping, or arrow keys */
function SelectionListener({
  onChange,
}: {
  onChange: (offset: number | undefined) => void;
}) {
  // An offset rather than the day, whose object is new on every render
  const offset = useActiveTooltipDataPoints<Day>()?.[0]?.offset;
  useEffect(() => {
    onChange(offset);
  }, [offset, onChange]);
  return null;
}

/** A weekly label, aligned inward at the chart's edge so "Today" isn't cut off */
function DayTick({
  x,
  y,
  bar,
  isFirst,
}: {
  x: number | string;
  y: number | string;
  bar: Day;
  isFirst: boolean;
}) {
  return (
    <text
      x={x}
      y={y}
      dy="0.71em"
      textAnchor={bar.offset !== 0 ? "middle" : isFirst ? "start" : "end"}
      fill="var(--color-muted-foreground)"
    >
      {bar.offset === 0
        ? "Today"
        : bar.date.toLocaleDateString("en", { month: "short", day: "numeric" })}
    </text>
  );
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

function formatDay({ offset, date }: { offset: number; date: Date }) {
  return offset === 0
    ? "Today"
    : date.toLocaleDateString("en", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
}
