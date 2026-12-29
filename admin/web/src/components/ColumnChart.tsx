import { useRef, useState, type KeyboardEvent } from "react";
import { cx } from "../lib/cx";
import { axisTop } from "../lib/scale";

export type ChartColumn = Readonly<{ key: string; label: string; value: number }>;

type ColumnChartProps = Readonly<{
  // What the columns are, for screen readers: "Gross bookings per day".
  title: string;
  columns: readonly ChartColumn[];
  // A value on a column's cap, and on the axis.
  format: (value: number) => string;
  tick: (value: number) => string;
  // Counts: whole steps on the axis.
  whole?: boolean;
  // The column in red: the period still running.
  highlight?: number;
  // A column in a line: its name, and the line over the chart while it's under the pointer or in focus.
  readout: (index: number) => string;
}>;

// The plot is 288 px tall over 32 px of labels; the axis labels take the 52 px on the left.
const PLOT_PX = 288;
const LABELS_PX = 32;
const QUARTERS = [4, 3, 2, 1, 0];

// Columns from one baseline under four gridlines, at most 24 px wide. Each is a button named by its readout: the one
// under the pointer or in focus darkens, shows its value on its cap and its line above the chart; otherwise the
// highlighted (or last) column does. Tab lands on one column and the arrow keys move along them.
export function ColumnChart({ title, columns, format, tick, whole, highlight, readout }: ColumnChartProps) {
  // The column last put under the pointer or in focus, until it's left; and the one in focus, which Tab comes back to.
  const [shown, setShown] = useState<number>();
  const [focused, setFocused] = useState<number>();
  const group = useRef<HTMLFieldSetElement>(null);
  const last = columns.length - 1;
  const fallback = highlight ?? last;
  const active = Math.min(shown ?? fallback, last);
  const tabStop = Math.min(focused ?? fallback, last);
  const top = axisTop(Math.max(0, ...columns.map((column) => column.value)), whole ?? false);
  const { wide, narrow } = labelSpacing(columns.length);

  function move(event: KeyboardEvent, from: number) {
    const to = ({ ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last } as Record<string, number>)[event.key];
    if (to === undefined || to < 0 || to > last) return;
    event.preventDefault();
    group.current?.querySelectorAll("button")[to]?.focus();
  }

  if (columns.length === 0) return null;
  return (
    <div>
      <p className="mb-5 text-muted">{readout(active)}</p>
      <div className="relative pl-[52px]" style={{ height: PLOT_PX + LABELS_PX + 24 }}>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-6 text-caption text-faint"
          style={{ height: PLOT_PX }}
        >
          {QUARTERS.map((quarter) => (
            <div
              key={quarter}
              className={cx("absolute inset-x-0 border-t", quarter === 0 ? "border-axis" : "border-hairline")}
              style={{ top: ((4 - quarter) / 4) * PLOT_PX }}
            >
              <span className="absolute -top-2.5 bg-paper pr-2">{tick((top * quarter) / 4)}</span>
            </div>
          ))}
        </div>
        <fieldset ref={group} aria-label={title} className="relative flex h-full min-w-0">
          {columns.map((column, i) => {
            const height = (column.value / top) * PLOT_PX;
            const fromEnd = last - i;
            return (
              <button
                key={column.key}
                type="button"
                aria-label={readout(i)}
                tabIndex={i === tabStop ? 0 : -1}
                onMouseEnter={() => setShown(i)}
                onMouseLeave={() => setShown(undefined)}
                onFocus={() => {
                  setShown(i);
                  setFocused(i);
                }}
                onBlur={() => {
                  setShown(undefined);
                  setFocused(undefined);
                }}
                onKeyDown={(event) => move(event, i)}
                className="relative h-full min-w-0 flex-1 cursor-default rounded-md"
              >
                <span
                  className={cx(
                    "absolute left-1/2 w-[62%] max-w-6 -translate-x-1/2 rounded-t-[4px]",
                    barColor(i, active, highlight),
                  )}
                  style={{ bottom: LABELS_PX, height }}
                />
                {i === active && (
                  <span
                    className={cx(
                      "absolute rounded bg-paper px-1 text-caption font-semibold whitespace-nowrap",
                      alignment(i, last),
                    )}
                    style={{ bottom: LABELS_PX + height + 4 }}
                  >
                    {format(column.value)}
                  </span>
                )}
                {fromEnd % wide === 0 && (
                  <span
                    className={cx(
                      "absolute bottom-1 text-caption whitespace-nowrap",
                      alignment(i, last),
                      i === active ? "text-ink" : "text-faint",
                      fromEnd % narrow !== 0 && "hidden wide:inline",
                    )}
                  >
                    {column.label}
                  </span>
                )}
              </button>
            );
          })}
        </fieldset>
      </div>
    </div>
  );
}

function barColor(i: number, active: number, highlight: number | undefined) {
  if (i === highlight) return "bg-brand";
  return i === active ? "bg-bar-deep" : "bg-bar";
}

// Text over or under a column: centred on it, but at either end of the chart flush with the outer side of the column's
// bar (half of 62%, at most 12 px, from its middle), so it stays inside the chart however narrow the columns.
function alignment(i: number, last: number) {
  if (last > 0 && i === 0) return "left-[calc(50%_-_min(31%,12px))]";
  if (last > 0 && i === last) return "right-[calc(50%_-_min(31%,12px))]";
  return "left-1/2 -translate-x-1/2";
}

// Labels under every nth column, counted back from the last: at most 12 on a wide screen and 5 on a narrow one.
function labelSpacing(count: number) {
  const wide = Math.ceil(count / 12);
  return { wide, narrow: wide * Math.ceil(count / wide / 5) };
}
