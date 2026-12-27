import type { IncomeReport } from "../api/admin";
import type { KpiItem } from "../components/KpiStrip";
import { change, formatFigure, type FigureKind } from "./format";

// The figures of an income report, as tiles.

export type Totals = IncomeReport["totals"];
type Figures = Pick<Totals, "grossBookings" | "serviceFees" | "confirmedBookings">;

const gross = (figures: Figures) => figures.grossBookings;
const fees = (figures: Figures) => figures.serviceFees;
const confirmed = (figures: Figures) => figures.confirmedBookings;

// What's left of the gross after the platform's fees, to the cent.
export const hostEarnings = (figures: Figures) => Math.round((figures.grossBookings - figures.serviceFees) * 100) / 100;

export type Metric = Readonly<{
  label: string;
  kind: FigureKind;
  of: (totals: Totals) => number | undefined;
  // Per bucket, for the sparkline.
  trend?: (bucket: Figures) => number;
}>;

export const GROSS: Metric = { label: "Gross bookings", kind: "money", of: gross, trend: gross };
export const FEES: Metric = { label: "Platform fees", kind: "money", of: fees, trend: fees };
export const EARNINGS: Metric = { label: "Host earnings", kind: "money", of: hostEarnings, trend: hostEarnings };
export const CONFIRMED: Metric = { label: "Confirmed bookings", kind: "count", of: confirmed, trend: confirmed };
export const NIGHTS: Metric = { label: "Nights", kind: "count", of: (totals) => totals.nights };
// No bookings, no average.
export const AVERAGE: Metric = {
  label: "Average booking",
  kind: "money",
  of: (totals) => (totals.confirmedBookings > 0 ? totals.grossBookings / totals.confirmedBookings : undefined),
};

// A metric's tile: its value in the report ("—" when it has none), its change against the totals before (when there
// are some to compare) and its trend per bucket.
export function kpi({ label, kind, of, trend }: Metric, report: IncomeReport, before: Totals | undefined): KpiItem {
  const value = of(report.totals);
  const previous = before && of(before);
  return {
    label,
    value: value === undefined ? "—" : formatFigure(value, kind),
    change: value === undefined || previous === undefined ? undefined : change(value, previous, kind),
    series: trend && report.series.map(trend),
  };
}
