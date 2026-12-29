// The date ranges the console reports on, in the browser's time zone: the last 7, 30 or 90 days ending today, or the
// last 12 months ending this month, each with the range of the same length just before it.
export type RangeKey = "7d" | "30d" | "90d" | "12m";
export type Interval = "day" | "week" | "month";
export type Span = { from: Date; to: Date };
export type Range = Span & { interval: Interval; previous: Span };

const DAYS = { "7d": 7, "30d": 30, "90d": 90 } as const;

// Dates are built from local calendar parts, so each bound is a local midnight even across a daylight-saving change.
export function rangeOf(key: RangeKey, now: Date): Range {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  if (key === "12m") {
    return {
      from: new Date(year, month - 11, 1),
      to: new Date(year, month + 1, 1),
      interval: "month",
      previous: { from: new Date(year, month - 23, 1), to: new Date(year, month - 11, 1) },
    };
  }
  const days = DAYS[key];
  return {
    from: new Date(year, month, day + 1 - days),
    to: new Date(year, month, day + 1),
    interval: key === "90d" ? "week" : "day",
    previous: { from: new Date(year, month, day + 1 - 2 * days), to: new Date(year, month, day + 1 - days) },
  };
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
