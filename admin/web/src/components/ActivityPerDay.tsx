import type { CategoryDay, Category } from "../lib/activity";
import { formatBucket, formatCount } from "../lib/format";
import { plural } from "../lib/plural";
import { ChartPanel } from "./ChartPanel";
import { ColumnChart } from "./ColumnChart";

const PARTS: readonly Readonly<{ key: Category; name: string }>[] = [
  { key: "bookings", name: "Bookings" },
  { key: "accounts", name: "Accounts" },
  { key: "rooms", name: "Rooms" },
];

const total = (day: CategoryDay) => day.bookings + day.accounts + day.rooms;

// What happened each day, today in red; a day's readout splits it into bookings, accounts and rooms.
export function ActivityPerDay({ days, refreshing }: Readonly<{ days: readonly CategoryDay[]; refreshing: boolean }>) {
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
