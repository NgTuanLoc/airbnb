import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { incomeQuery, type IncomeReport } from "../api/admin";
import { ChartPanel, type ChartTable } from "../components/ChartPanel";
import { ColumnChart } from "../components/ColumnChart";
import { KpiStrip } from "../components/KpiStrip";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { Select } from "../components/Select";
import { TopRoomsPanel } from "../components/TopRooms";
import { formatBucket, formatMoney, moneyFormatFor } from "../lib/format";
import { plural } from "../lib/plural";
import { AVERAGE, CONFIRMED, EARNINGS, FEES, GROSS, hostEarnings, kpi, NIGHTS, type Totals } from "../lib/income";
import { rangeOf, type Interval, type RangeKey } from "../lib/ranges";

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
  const current = useQuery({ ...incomeQuery(span, span.interval), placeholderData: keepPreviousData });
  const previous = useQuery({ ...incomeQuery(span.previous, span.interval), placeholderData: keepPreviousData });
  // Changes only between two reports of the chosen range, never one still showing the last range.
  const before = current.isPlaceholderData || previous.isPlaceholderData ? undefined : previous.data?.totals;

  return (
    <>
      <PageHeader
        title="Income"
        purpose="What the marketplace earned, and from which rooms"
        filters={
          <Select
            label="Range"
            value={range}
            options={RANGES}
            onChange={(value) => void navigate({ search: { range: value } })}
          />
        }
      />
      <Loaded query={current} what="the income">
        {(report) => (
          <IncomeBody
            report={report}
            before={before}
            versus={RANGES.find((option) => option.value === range)?.versus ?? ""}
            refreshing={current.isPlaceholderData}
          />
        )}
      </Loaded>
    </>
  );
}

type IncomeBodyProps = Readonly<{ report: IncomeReport; before?: Totals; versus: string; refreshing: boolean }>;

function IncomeBody({ report, before, versus, refreshing }: IncomeBodyProps) {
  const columns = report.series.map((bucket) => ({
    label: formatBucket(bucket.start, report.interval),
    earnings: hostEarnings(bucket),
    fees: bucket.serviceFees,
    gross: bucket.grossBookings,
    bookings: bucket.confirmedBookings,
    short: formatBucket(bucket.start, report.interval, { short: true }),
  }));
  const title = `Gross bookings per ${report.interval}`;
  const named = (label: string) => (report.interval === "week" ? `Week of ${label}` : label);
  const items = [
    { ...kpi(GROSS, report, before), hero: true },
    ...[FEES, EARNINGS, CONFIRMED, NIGHTS, AVERAGE].map((metric) => kpi(metric, report, before)),
  ];
  return (
    <div className="grid gap-6">
      <KpiStrip items={items} versus={versus} refreshing={refreshing} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChartPanel title={title} table={bucketTable(columns, report.interval)} refreshing={refreshing}>
          <ColumnChart
            title={title}
            columns={columns.map(({ label, short, gross }) => ({ key: label, label: short, value: gross }))}
            format={(amount) => formatMoney(amount, { compact: true })}
            tick={moneyFormatFor(Math.max(0, ...columns.map((column) => column.gross)))}
            highlight={columns.length - 1}
            readout={(i) => {
              const { label, gross, bookings } = columns[i];
              return `${named(label)}: ${formatMoney(gross, { compact: true })} from ${plural(bookings, "booking")}`;
            }}
          />
        </ChartPanel>
        <TopRoomsPanel rooms={report.topListings} refreshing={refreshing} />
      </div>
    </div>
  );
}

const BUCKET_NAMES: Record<Interval, string> = { day: "Day", week: "Week of", month: "Month" };

type IncomeColumn = { label: string; short: string; earnings: number; fees: number; gross: number; bookings: number };

function bucketTable(columns: readonly IncomeColumn[], interval: Interval): ChartTable {
  return {
    columns: [BUCKET_NAMES[interval], "Host earnings", "Platform fees", "Gross bookings"],
    rows: columns.map(({ label, earnings, fees, gross }) => ({
      key: label,
      cells: [label, ...[earnings, fees, gross].map((amount) => formatMoney(amount, { cents: true }))],
    })),
  };
}
