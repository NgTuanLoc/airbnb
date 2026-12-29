import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { incomeQuery, type IncomeReport } from "../api/admin";
import { ChartPanel, type ChartTable } from "../components/ChartPanel";
import { ColumnChart } from "../components/ColumnChart";
import { Kpis } from "../components/Kpis";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { TopRooms } from "../components/TopRooms";
import { cx } from "../lib/cx";
import { formatBucket, formatMoney, moneyFormatFor } from "../lib/format";
import { AVERAGE, CONFIRMED, EARNINGS, FEES, GROSS, hostEarnings, kpi, NIGHTS, type Totals } from "../lib/income";
import { pillClass } from "../lib/pill";
import { plural } from "../lib/plural";
import { rangeOf, type Interval, type RangeKey } from "../lib/ranges";

const route = getRouteApi("/_console/income");

type Range = Readonly<{ value: RangeKey; label: string; versus: string }>;

const RANGES: readonly Range[] = [
  { value: "7d", label: "Last 7 days", versus: "the 7 days before" },
  { value: "30d", label: "Last 30 days", versus: "the 30 days before" },
  { value: "90d", label: "Last 90 days", versus: "the 90 days before" },
  { value: "12m", label: "Last 12 months", versus: "the 12 months before" },
];

// What the marketplace earned in the range, against the range before it, and the rooms it came from.
export function Income() {
  const { range } = route.useSearch();
  // The ranges end on the day the page opened.
  const [now] = useState(() => new Date());
  const span = rangeOf(range, now);
  const current = useQuery({ ...incomeQuery(span, span.interval), placeholderData: keepPreviousData });
  const previous = useQuery({ ...incomeQuery(span.previous, span.interval), placeholderData: keepPreviousData });
  // Changes only between two reports of the chosen range, never one still showing the last range.
  const before = current.isPlaceholderData || previous.isPlaceholderData ? undefined : previous.data?.totals;
  const chosen = RANGES.find((option) => option.value === range) ?? RANGES[1];

  return (
    <>
      <PageHeader title="Income" purpose="What the marketplace earned, and from which rooms" />
      <nav aria-label="Range" className="flex flex-wrap gap-2.5 pb-7">
        {RANGES.map(({ value, label }) => (
          <Link
            key={value}
            from="/income"
            to="/income"
            search={{ range: value }}
            activeOptions={{ exact: true }}
            activeProps={{ className: pillClass(true) }}
            inactiveProps={{ className: pillClass(false) }}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Loaded query={current} what="the income">
        {(report) => (
          <IncomeBody report={report} before={before} range={chosen} refreshing={current.isPlaceholderData} />
        )}
      </Loaded>
    </>
  );
}

type IncomeBodyProps = Readonly<{ report: IncomeReport; before?: Totals; range: Range; refreshing: boolean }>;

function IncomeBody({ report, before, range, refreshing }: IncomeBodyProps) {
  return (
    <div className="grid gap-12">
      <Summary report={report} before={before} range={range} refreshing={refreshing} />
      <Kpis
        items={[CONFIRMED, NIGHTS, AVERAGE].map((metric) => kpi(metric, report, before, range.versus))}
        refreshing={refreshing}
      />
      <GrossChart report={report} refreshing={refreshing} />
      <TopRooms rooms={report.topListings} refreshing={refreshing} />
    </div>
  );
}

const dollars = (amount: number) => formatMoney(Math.round(amount));

// The design's payout card: the range's gross, large, and a bar of how it splits between the hosts and the platform;
// the legend beneath says the same in words, with how each part moved.
function Summary({ report, before, range, refreshing }: IncomeBodyProps) {
  const titleId = useId();
  const { totals } = report;
  const note = (metric: typeof GROSS) => kpi(metric, report, before, range.versus).note;
  const parts = [
    { name: "Host earnings", amount: hostEarnings(totals), note: note(EARNINGS), color: "bg-teal" },
    { name: "Platform fees", amount: totals.serviceFees, note: note(FEES), color: "bg-amber" },
  ];
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={refreshing}
      className={cx(
        "rounded-[32px] bg-panel px-[clamp(20px,2.6vw,36px)] pt-8 pb-[34px] transition-opacity",
        refreshing && "opacity-60",
      )}
    >
      <h2 id={titleId} className="font-medium text-muted">
        Gross bookings, {range.label.toLowerCase()}
      </h2>
      <p className="text-hero font-semibold">{dollars(totals.grossBookings)}</p>
      <p className="text-lead text-muted">{note(GROSS)}</p>
      {totals.grossBookings > 0 && (
        <div aria-hidden="true" className="mt-[26px] flex h-7 gap-0.5">
          {parts.map((part) => (
            <span
              key={part.name}
              className={cx("min-w-3 basis-0 rounded-[5px]", part.color)}
              style={{ flexGrow: part.amount }}
            />
          ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-11 gap-y-3.5 pt-[18px]">
        {parts.map((part) => (
          <li key={part.name} className="flex gap-2.5">
            <span aria-hidden="true" className={cx("mt-1 h-4 w-3 flex-none rounded-[3px]", part.color)} />
            <span>
              <span className="font-semibold">
                {part.name}, {dollars(part.amount)}
              </span>
              <span className="block text-small text-muted">{part.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The gross per day, week or month, the latest in red.
function GrossChart({ report, refreshing }: Readonly<{ report: IncomeReport; refreshing: boolean }>) {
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
  return (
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
