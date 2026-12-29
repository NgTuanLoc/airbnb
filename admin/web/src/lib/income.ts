import type { IncomeReport } from "../api/admin";
import type { Kpi } from "../components/Kpis";
import { change, changeNote, formatFigure, type Change, type FigureKind } from "./format";

// The figures of an income report.

export type Totals = IncomeReport["totals"];
type Figures = Pick<Totals, "grossBookings" | "serviceFees" | "confirmedBookings">;

// What's left of the gross after the platform's fees, to the cent.
export const hostEarnings = (figures: Figures) => Math.round((figures.grossBookings - figures.serviceFees) * 100) / 100;

// More is better for every figure here.
const TONES = { up: "better", down: "worse", flat: undefined } as const;
export const toneOf = (moved: Change) => TONES[moved.direction];

export type Metric = Readonly<{ label: string; kind: FigureKind; of: (totals: Totals) => number | undefined }>;

export const GROSS: Metric = { label: "Gross bookings", kind: "money", of: (totals) => totals.grossBookings };
export const FEES: Metric = { label: "Platform fees", kind: "money", of: (totals) => totals.serviceFees };
export const EARNINGS: Metric = { label: "Host earnings", kind: "money", of: hostEarnings };
export const CONFIRMED: Metric = {
  label: "Confirmed bookings",
  kind: "count",
  of: (totals) => totals.confirmedBookings,
};
export const NIGHTS: Metric = { label: "Nights", kind: "count", of: (totals) => totals.nights };
// No bookings, no average.
export const AVERAGE: Metric = {
  label: "Average booking",
  kind: "money",
  of: (totals) => (totals.confirmedBookings > 0 ? totals.grossBookings / totals.confirmedBookings : undefined),
};

// A metric's figure: its value in the report ("—" when it has none) and, when there's one to compare with, how it
// moved against the totals before, in words.
export function kpi(
  { label, kind, of }: Metric,
  report: IncomeReport,
  before: Totals | undefined,
  versus: string,
): Kpi {
  const value = of(report.totals);
  if (value === undefined) return { label, value: "—" };
  const figure = { label, value: formatFigure(value, kind) };
  const previous = before && of(before);
  if (previous === undefined) return figure;
  const moved = change(value, previous, kind);
  return { ...figure, note: changeNote(moved, versus), tone: toneOf(moved) };
}
