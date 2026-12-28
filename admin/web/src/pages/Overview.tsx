import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { incomeQuery } from "../api/admin";
import { dailyQuery, entriesQuery, LIVE_MS } from "../api/audit";
import { ChartPanel } from "../components/ChartPanel";
import { ColumnChart } from "../components/ColumnChart";
import { FeedContent, LiveLabel } from "../components/Feed";
import { KpiStrip, type KpiItem } from "../components/KpiStrip";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";
import { Select } from "../components/Select";
import { TopRoomsPanel } from "../components/TopRooms";
import { newAccounts, type Category, type CategoryDay } from "../lib/activity";
import { change, formatBucket, formatCount, formatFigure } from "../lib/format";
import { CONFIRMED, FEES, GROSS, kpi } from "../lib/income";
import { plural } from "../lib/plural";
import { rangeOf, type RangeKey } from "../lib/ranges";

const route = getRouteApi("/_console/");

const RANGES: readonly { value: Exclude<RangeKey, "12m">; label: string; versus: string }[] = [
  { value: "7d", label: "Last 7 days", versus: "prior 7 days" },
  { value: "30d", label: "Last 30 days", versus: "prior 30 days" },
  { value: "90d", label: "Last 90 days", versus: "prior 90 days" },
];

const PARTS: readonly Readonly<{ key: Category; name: string }>[] = [
  { key: "bookings", name: "Bookings" },
  { key: "accounts", name: "Accounts" },
  { key: "rooms", name: "Rooms" },
];
const total = (day: CategoryDay) => day.bookings + day.accounts + day.rooms;

const HAPPENING_NOW = 8;
const TOP_ROOMS = 5;

// How the marketplace did in the range against the one before, what is happening now, and where it comes from.
export function Overview() {
  const { range } = route.useSearch();
  const navigate = route.useNavigate();
  // The ranges end on the day the page opened.
  const [now] = useState(() => new Date());
  const span = rangeOf(range, now);
  const income = useQuery({ ...incomeQuery(span, span.interval), placeholderData: keepPreviousData });
  const incomeBefore = useQuery({ ...incomeQuery(span.previous, span.interval), placeholderData: keepPreviousData });
  const daily = useQuery({ ...dailyQuery(span), placeholderData: keepPreviousData });
  const dailyBefore = useQuery({ ...dailyQuery(span.previous), placeholderData: keepPreviousData });
  // Changes only between two answers for the chosen range, never one still showing the last range.
  const totalsBefore =
    income.isPlaceholderData || incomeBefore.isPlaceholderData ? undefined : incomeBefore.data?.totals;
  const daysBefore = daily.isPlaceholderData || dailyBefore.isPlaceholderData ? undefined : dailyBefore.data;

  return (
    <>
      <PageHeader
        title="Overview"
        purpose="How the marketplace is doing, and what is happening now"
        filters={
          <Select
            label="Range"
            value={range}
            options={RANGES}
            onChange={(value) => void navigate({ search: { range: value } })}
          />
        }
      />
      <div className="grid gap-6">
        <Loaded query={income} waitsFor={[daily]} what="the income">
          {(report) => (
            <KpiStrip
              items={[
                ...[GROSS, FEES, CONFIRMED].map((metric) => kpi(metric, report, totalsBefore)),
                newAccountsTile(daily.data, daysBefore),
              ]}
              versus={RANGES.find((option) => option.value === range)?.versus ?? ""}
              refreshing={income.isPlaceholderData || daily.isPlaceholderData}
            />
          )}
        </Loaded>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <HappeningNow />
          <div className="grid gap-6">
            <Loaded query={daily} what="the activity" title="Activity per day">
              {(days) => <ActivityPerDay days={days} refreshing={daily.isPlaceholderData} />}
            </Loaded>
            <Loaded query={income} what="the income" title="Top rooms by gross">
              {(report) => (
                <TopRoomsPanel rooms={report.topListings.slice(0, TOP_ROOMS)} refreshing={income.isPlaceholderData} />
              )}
            </Loaded>
          </div>
        </div>
      </div>
    </>
  );
}

// Registrations in the range, against the range before, with their trend per day.
function newAccountsTile(
  days: readonly CategoryDay[] | undefined,
  before: readonly CategoryDay[] | undefined,
): KpiItem {
  const label = "New accounts";
  if (!days) return { label, value: "—" };
  const value = newAccounts(days);
  return {
    label,
    value: formatFigure(value, "count"),
    change: before && change(value, newAccounts(before), "count"),
    series: days.map((day) => day.newAccounts),
  };
}

// The newest entries, read again every 5 seconds; what arrives slides in.
function HappeningNow() {
  const feed = useQuery({ ...entriesQuery({ limit: HAPPENING_NOW }), refetchInterval: LIVE_MS });
  return (
    <Panel title="Happening now" actions={<LiveLabel>Live</LiveLabel>} pending={feed.isPending}>
      <FeedContent
        feed={feed.data}
        asOf={feed.dataUpdatedAt}
        live
        error={feed.error}
        onRetry={() => void feed.refetch()}
      />
      <Link to="/activity" className="mt-5 inline-block text-sm font-medium underline underline-offset-[3px]">
        View all activity
      </Link>
    </Panel>
  );
}

function ActivityPerDay({ days, refreshing }: Readonly<{ days: readonly CategoryDay[]; refreshing: boolean }>) {
  const columns = days.map((day) => ({ ...day, label: formatBucket(day.date, "day") }));
  const table = {
    columns: ["Day", ...PARTS.map((part) => part.name)],
    rows: columns.map((column) => ({
      key: column.date,
      cells: [column.label, ...PARTS.map((part) => formatCount(column[part.key]))],
    })),
  };
  return (
    <ChartPanel title="Activity per day" table={table} refreshing={refreshing}>
      <ColumnChart
        title="Activity per day"
        columns={columns.map((column) => ({ key: column.date, label: column.label, value: total(column) }))}
        format={formatCount}
        tick={formatCount}
        whole
        highlight={columns.length - 1}
        readout={(i) => {
          const day = columns[i];
          const parts = PARTS.map((part) => `${formatCount(day[part.key])} on ${part.name.toLowerCase()}`);
          return `${day.label}, ${plural(total(day), "action")}: ${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
        }}
      />
    </ChartPanel>
  );
}
