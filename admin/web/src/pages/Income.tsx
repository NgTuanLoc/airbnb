import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { incomeQuery, type IncomeReport } from "../api/admin";
import { ChartPanel, type ChartTable } from "../components/ChartPanel";
import { IncomeChart, type IncomeBucket } from "../components/IncomeChart";
import { KpiStrip, type KpiItem } from "../components/KpiStrip";
import { LoadError } from "../components/LoadError";
import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";
import { RangeSelect } from "../components/RangeSelect";
import { TopRoomsChart } from "../components/TopRoomsChart";
import { change, formatBucket, formatCount, formatFigure, formatMoney, type FigureKind } from "../lib/format";
import { browserTimeZone, rangeOf, type Interval, type RangeKey, type Span } from "../lib/ranges";

const route = getRouteApi("/_console/income");

const RANGES: readonly { value: RangeKey; label: string; versus: string }[] = [
  { value: "7d", label: "Last 7 days", versus: "prior 7 days" },
  { value: "30d", label: "Last 30 days", versus: "prior 30 days" },
  { value: "90d", label: "Last 90 days", versus: "prior 90 days" },
  { value: "12m", label: "Last 12 months", versus: "prior 12 months" },
];

// What the marketplace earned in the range, against the range before it, and the rooms it came from.
export function Income() {
  const { range } = route.useSearch();
  const navigate = route.useNavigate();
  // The ranges end on the day the page opened.
  const [now] = useState(() => new Date());
  const span = rangeOf(range, now);
  const timeZone = browserTimeZone();
  const paramsOf = ({ from, to }: Span) => ({
    from: from.toISOString(),
    to: to.toISOString(),
    timeZone,
    interval: span.interval,
  });
  const current = useQuery({ ...incomeQuery(paramsOf(span)), placeholderData: keepPreviousData });
  const previous = useQuery({ ...incomeQuery(paramsOf(span.previous)), placeholderData: keepPreviousData });
  // Changes only between two reports of the chosen range, never one still showing the last range.
  const before = current.isPlaceholderData || previous.isPlaceholderData ? undefined : previous.data?.totals;

  return (
    <>
      <PageHeader
        title="Income"
        purpose="What the marketplace earned, and from which rooms"
        filters={
          <RangeSelect value={range} options={RANGES} onChange={(value) => void navigate({ search: { range: value } })} />
        }
      />
      <IncomeBody
        current={current}
        before={before}
        versus={RANGES.find((option) => option.value === range)?.versus ?? ""}
      />
    </>
  );
}

type IncomeBodyProps = Readonly<{
  current: UseQueryResult<IncomeReport>;
  before?: IncomeReport["totals"];
  versus: string;
}>;

function IncomeBody({ current, before, versus }: IncomeBodyProps) {
  if (current.isPending) return <Panel pending />;
  if (!current.data) {
    return (
      <Panel>
        <LoadError what="the income" error={current.error} onRetry={() => void current.refetch()} />
      </Panel>
    );
  }
  const report = current.data;
  const refreshing = current.isPlaceholderData;
  const buckets = report.series.map((bucket) => ({
    label: formatBucket(bucket.start, report.interval),
    earnings: earnings(bucket),
    fees: bucket.serviceFees,
    gross: bucket.grossBookings,
  }));
  return (
    <div className="grid gap-6">
      <KpiStrip items={kpis(report, before)} versus={versus} refreshing={refreshing} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChartPanel
          title={`Gross bookings per ${report.interval}`}
          table={bucketTable(buckets, report.interval)}
          refreshing={refreshing}
        >
          <IncomeChart buckets={buckets} />
        </ChartPanel>
        <ChartPanel title="Top rooms by gross" table={roomTable(report.topListings)} refreshing={refreshing}>
          <TopRoomsChart rooms={report.topListings} />
        </ChartPanel>
      </div>
    </div>
  );
}

type Totals = IncomeReport["totals"];
type Figures = Pick<Totals, "grossBookings" | "serviceFees" | "confirmedBookings">;

const cents = (amount: number) => Math.round(amount * 100) / 100;
const gross = (figures: Figures) => figures.grossBookings;
const fees = (figures: Figures) => figures.serviceFees;
// Host earnings are what's left of the gross after the platform's fees.
const earnings = (figures: Figures) => cents(figures.grossBookings - figures.serviceFees);
const confirmed = (figures: Figures) => figures.confirmedBookings;

type Metric = Readonly<{
  label: string;
  kind: FigureKind;
  of: (totals: Totals) => number | undefined;
  // Per bucket, for the sparkline.
  trend?: (bucket: Figures) => number;
  hero?: boolean;
}>;

const METRICS: readonly Metric[] = [
  { label: "Gross bookings", kind: "money", of: gross, trend: gross, hero: true },
  { label: "Platform fees", kind: "money", of: fees, trend: fees },
  { label: "Host earnings", kind: "money", of: earnings, trend: earnings },
  { label: "Confirmed bookings", kind: "count", of: confirmed, trend: confirmed },
  { label: "Nights", kind: "count", of: (totals) => totals.nights },
  // No bookings, no average.
  {
    label: "Average booking",
    kind: "money",
    of: (totals) => (totals.confirmedBookings > 0 ? totals.grossBookings / totals.confirmedBookings : undefined),
  },
];

function kpis(report: IncomeReport, before: Totals | undefined): KpiItem[] {
  return METRICS.map(({ label, kind, of, trend, hero }) => {
    const value = of(report.totals);
    const previous = before && of(before);
    return {
      label,
      hero,
      value: value === undefined ? "—" : formatFigure(value, kind),
      change: value === undefined || previous === undefined ? undefined : change(value, previous, kind),
      series: trend && report.series.map(trend),
    };
  });
}

const BUCKET_NAMES: Record<Interval, string> = { day: "Day", week: "Week of", month: "Month" };

function bucketTable(buckets: readonly IncomeBucket[], interval: Interval): ChartTable {
  return {
    columns: [BUCKET_NAMES[interval], "Host earnings", "Platform fees", "Gross bookings"],
    rows: buckets.map((bucket) => ({
      key: bucket.label,
      cells: [bucket.label, ...[bucket.earnings, bucket.fees, bucket.gross].map((amount) => formatMoney(amount, { cents: true }))],
    })),
  };
}

function roomTable(rooms: IncomeReport["topListings"]): ChartTable {
  return {
    columns: ["Room", "Gross bookings", "Confirmed", "Nights"],
    rows: rooms.map((room) => ({
      key: room.listingId,
      cells: [
        room.title,
        formatMoney(room.grossBookings, { cents: true }),
        formatCount(room.confirmedBookings),
        formatCount(room.nights),
      ],
    })),
  };
}
