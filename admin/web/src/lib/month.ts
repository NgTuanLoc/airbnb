import type { Kpi } from "../components/Kpis";
import { change, changeNote, formatCount, formatFigure, formatMoney } from "./format";
import type { Totals } from "./income";
import type { Span } from "./ranges";

// The Overview's month so far: its figures against the same days of the month before.

const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short" });
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long" });
const wholePercent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });
const tenthsPercent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export type MonthToDate = Span & { previous: Span; name: string; days: string; previousDays: string };

// From the 1st to tonight's midnight (local), and the same days of the month before, which stop at its end: "1–27 Dec"
// against "1–27 Nov", or on 31 March "1–28 Feb".
export function monthToDate(now: Date): MonthToDate {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const from = new Date(year, month, 1);
  const to = new Date(year, month, day + 1);
  const previousTo = new Date(Math.min(new Date(year, month - 1, day + 1).getTime(), from.getTime()));
  const previous = { from: new Date(year, month - 1, 1), to: previousTo };
  return {
    from,
    to,
    previous,
    name: monthName.format(from),
    days: daysOf(from, to),
    previousDays: daysOf(previous.from, previous.to),
  };
}

// The days from the 1st (`from`) up to the day before `to`: "1–27 Dec", or "1 Jan" for one day. Written out, since
// engines space formatRange's dash differently.
function daysOf(from: Date, to: Date) {
  const last = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1).getDate();
  return `${last === 1 ? 1 : `1–${last}`} ${shortMonth.format(from)}`;
}

type Days = Readonly<{ days: string; previousDays: string }>;

// The booking value, platform fees, nights booked, average night and cancelled share; each says how it compares once
// the month before is read.
export function monthKpis(now: Totals, before: Totals | undefined, { days, previousDays }: Days): Kpi[] {
  return [
    bookingValue(now, before, days, previousDays),
    {
      label: "Platform fees",
      value: formatFigure(now.serviceFees, "money"),
      note:
        now.grossBookings > 0
          ? `${wholePercent.format(now.serviceFees / now.grossBookings)} of booking value`
          : undefined,
    },
    nightsBooked(now, before, previousDays),
    averageNight(now, before, previousDays),
    cancelled(now, before, previousDays),
  ];
}

function bookingValue(now: Totals, before: Totals | undefined, days: string, previousDays: string): Kpi {
  const kpi = { label: `Booking value, ${days}`, value: formatFigure(now.grossBookings, "money") };
  if (!before) return kpi;
  const moved = change(now.grossBookings, before.grossBookings, "money");
  const tone = { up: "better", down: "worse", flat: undefined } as const;
  return { ...kpi, note: changeNote(moved, previousDays), tone: tone[moved.direction] };
}

function nightsBooked(now: Totals, before: Totals | undefined, previousDays: string): Kpi {
  const kpi = { label: "Nights booked", value: formatFigure(now.nights, "count") };
  if (!before) return kpi;
  return { ...kpi, ...difference(now.nights - before.nights, formatCount, "fewer", previousDays) };
}

const perNight = (totals: Totals) => (totals.nights > 0 ? totals.grossBookings / totals.nights : undefined);

function averageNight(now: Totals, before: Totals | undefined, previousDays: string): Kpi {
  const average = perNight(now);
  if (average === undefined) return { label: "Average night", value: "—" };
  const kpi = { label: "Average night", value: formatFigure(average, "money") };
  const earlier = before && perNight(before);
  if (earlier === undefined) return kpi;
  return {
    ...kpi,
    ...difference(Math.round(average - earlier), (amount) => formatMoney(amount), "less", previousDays),
  };
}

// A difference in words, more being better: "$74 more than 1–27 Nov", "9 fewer than 1–27 Nov", "The same as 1–27 Nov".
function difference(by: number, format: (amount: number) => string, less: string, versus: string) {
  if (by === 0) return { note: `The same as ${versus}` };
  const more = by > 0;
  return {
    note: `${format(Math.abs(by))} ${more ? "more" : less} than ${versus}`,
    tone: more ? "better" : "worse",
  } as const;
}

const cancelledShare = (totals: Totals) => {
  const decided = totals.confirmedBookings + totals.cancelledBookings;
  return decided > 0 ? totals.cancelledBookings / decided : undefined;
};

// Cancelled over confirmed and cancelled; fewer is better.
function cancelled(now: Totals, before: Totals | undefined, previousDays: string): Kpi {
  const share = cancelledShare(now);
  if (share === undefined) return { label: "Cancelled bookings", value: "—" };
  const kpi = { label: "Cancelled bookings", value: tenthsPercent.format(share) };
  const earlier = before && cancelledShare(before);
  if (earlier === undefined) return kpi;
  const was = tenthsPercent.format(earlier);
  if (was === kpi.value) return { ...kpi, note: `The same as ${previousDays}` };
  return share < earlier
    ? { ...kpi, note: `Down from ${was}`, tone: "better" }
    : { ...kpi, note: `Up from ${was}`, tone: "worse" };
}
