import type { Interval } from "./ranges";

// Figures and times as the console shows them, in the operator's own time zone. Money is in US dollars, as the site
// charges: whole amounts without cents.
const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const dollarsAndCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});
const compactDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const wholeNumber = new Intl.NumberFormat("en-US");
const compactNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

// Past this, a figure is compact: $48.2K, 12.9K.
const COMPACT_FROM = 10_000;

// "$812", "$319.20"; with cents, in a table's column: "$812.00"; compact, a figure in a tile: whole dollars, and
// "$48.2K" past 10,000.
export function formatMoney(amount: number, { cents = false, compact = false } = {}) {
  if (cents) return dollarsAndCents.format(amount);
  if (compact) return moneyFormatFor(Math.abs(amount))(amount);
  return (Number.isInteger(amount) ? wholeDollars : dollarsAndCents).format(amount);
}

// One style for a set of amounts (an axis, a chart's labels): compact when the largest reaches 10,000.
export function moneyFormatFor(largest: number): (amount: number) => string {
  return (amount) => (largest >= COMPACT_FROM ? compactDollars : wholeDollars).format(amount);
}

// "1,284"; compact: "12.9K" past 10,000.
export function formatCount(count: number, { compact = false } = {}) {
  return (compact && Math.abs(count) >= COMPACT_FROM ? compactNumber : wholeNumber).format(count);
}

export type FigureKind = "money" | "count";
export type Change = { text: string; direction: "up" | "down" | "flat" };

// A tile's figure.
export function formatFigure(value: number, kind: FigureKind) {
  return kind === "money" ? formatMoney(value, { compact: true }) : formatCount(value, { compact: true });
}

// The change from `previous` to `current`: a percentage, or against a previous zero the plain difference ("4", "$812").
// The direction is drawn beside it.
export function change(current: number, previous: number, kind: FigureKind): Change {
  if (previous === 0) {
    if (current === 0) return { text: "0%", direction: "flat" };
    return { text: formatFigure(Math.abs(current), kind), direction: current > 0 ? "up" : "down" };
  }
  const ratio = (current - previous) / Math.abs(previous);
  const text = percent.format(Math.abs(ratio));
  if (text === "0%") return { text, direction: "flat" };
  return { text, direction: ratio > 0 ? "up" : "down" };
}

// A change in words, against what it compares with: "20% more than the 30 days before", "The same as November".
export function changeNote({ text, direction }: Change, versus: string) {
  if (direction === "flat") return `The same as ${versus}`;
  return `${text} ${direction === "up" ? "more" : "less"} than ${versus}`;
}

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const DAY_MS = 86_400_000;

// "12:04"
export function formatTime(iso: string) {
  return clock.format(new Date(iso));
}

// The local day `iso` falls on, seen from `now`: "Today", "Yesterday" or "Monday, 21 December".
export function formatDay(iso: string, now: Date) {
  const date = new Date(iso);
  // Rounded: a day with a daylight-saving change is 23 or 25 hours long.
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${weekday.format(date)}, ${dayAndMonth.format(date)}`;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

// A report bucket's start, a calendar date ("2026-12-21"): "21 Dec" for a day or a week, "Dec 2026" for a month. Read
// in UTC, where the date parses, so it never shifts to the day before.
const bucketDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const bucketMonth = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const bucketMonthAlone = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

// Short: a month without its year ("Dec"), under a chart's column.
export function formatBucket(start: string, interval: Interval, { short = false } = {}) {
  if (interval !== "month") return bucketDay.format(new Date(start));
  return (short ? bucketMonthAlone : bucketMonth).format(new Date(start));
}

// A room's rating to one decimal ("4.9"), or "New" before its first review.
export const formatRating = (room: Readonly<{ rating: number; reviewCount: number }>) =>
  room.reviewCount > 0 ? room.rating.toFixed(1) : "New";

// A stay from check-in to check-out, calendar dates: "10–13 Jan 2027".
const stayDates = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatStay(checkIn: string, checkOut: string) {
  return stayDates.formatRange(new Date(checkIn), new Date(checkOut));
}

// A calendar date or an instant's day: "27 Dec 2026".
export function formatDate(iso: string) {
  return stayDates.format(new Date(iso));
}
