import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { incomeQuery, type IncomeReport } from "../api/admin";
import { ChartPanel, type ChartTable } from "../components/ChartPanel";
import { KpiStrip } from "../components/KpiStrip";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { RangeSelect } from "../components/RangeSelect";
import { StackedColumns, type StackPart } from "../components/StackedColumns";
import { TopRoomsPanel } from "../components/TopRooms";
import { formatBucket, formatMoney, moneyFormatFor } from "../lib/format";
import { AVERAGE, CONFIRMED, EARNINGS, FEES, GROSS, hostEarnings, kpi, NIGHTS, type Totals } from "../lib/income";
import { rangeOf, type Interval, type RangeKey } from "../lib/ranges";

const route = getRouteApi("/_console/income");

const RANGES: readonly { value: RangeKey; label: string; versus: string }[] = [
  { value: "7d", label: "Last 7 days", versus: "prior 7 days" },
  { value: "30d", label: "Last 30 days", versus: "prior 30 days" },
  { value: "90d", label: "Last 90 days", versus: "prior 90 days" },
  { value: "12m", label: "Last 12 months", versus: "prior 12 months" },
];

const PARTS: readonly StackPart<"earnings" | "fees">[] = [
  { key: "earnings", name: "Host earnings", color: "var(--color-slot1)", swatch: "bg-slot1" },
  { key: "fees", name: "Platform fees", color: "var(--color-slot2)", swatch: "bg-slot2" },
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
          <RangeSelect value={range} options={RANGES} onChange={(value) => void navigate({ search: { range: value } })} />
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
  }));
  const items = [
    { ...kpi(GROSS, report, before), hero: true },
    ...[FEES, EARNINGS, CONFIRMED, NIGHTS, AVERAGE].map((metric) => kpi(metric, report, before)),
  ];
  return (
    <div className="grid gap-6">
      <KpiStrip items={items} versus={versus} refreshing={refreshing} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChartPanel
          title={`Gross bookings per ${report.interval}`}
          table={bucketTable(columns, report.interval)}
          refreshing={refreshing}
        >
          <StackedColumns
            columns={columns}
            parts={PARTS}
            format={formatMoney}
            tick={moneyFormatFor(Math.max(0, ...columns.map((column) => column.gross)))}
            totalName="gross"
          />
        </ChartPanel>
        <TopRoomsPanel rooms={report.topListings} refreshing={refreshing} />
      </div>
    </div>
  );
}

const BUCKET_NAMES: Record<Interval, string> = { day: "Day", week: "Week of", month: "Month" };

type IncomeColumn = { label: string; earnings: number; fees: number; gross: number };

function bucketTable(columns: readonly IncomeColumn[], interval: Interval): ChartTable {
  return {
    columns: [BUCKET_NAMES[interval], "Host earnings", "Platform fees", "Gross bookings"],
    rows: columns.map(({ label, earnings, fees, gross }) => ({
      key: label,
      cells: [label, ...[earnings, fees, gross].map((amount) => formatMoney(amount, { cents: true }))],
    })),
  };
}
