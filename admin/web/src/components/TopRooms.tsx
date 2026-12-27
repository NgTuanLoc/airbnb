import { Link } from "@tanstack/react-router";
import type { IncomeReport } from "../api/admin";
import { formatCount, formatMoney, moneyFormatFor } from "../lib/format";
import { ChartPanel } from "./ChartPanel";

type Room = IncomeReport["topListings"][number];

// The rooms ranked by gross, with their numbers in its Table view.
export function TopRoomsPanel({ rooms, refreshing }: Readonly<{ rooms: readonly Room[]; refreshing?: boolean }>) {
  const table = {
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
  return (
    <ChartPanel title="Top rooms by gross" table={table} refreshing={refreshing}>
      <TopRoomsChart rooms={rooms} />
    </ChartPanel>
  );
}

// A bar in slot 1 for each room, as long as its share of the first, with the gross at its end. The name above it opens
// the room.
function TopRoomsChart({ rooms }: Readonly<{ rooms: readonly Room[] }>) {
  if (rooms.length === 0) return <p className="text-slate">No confirmed bookings in this range.</p>;
  const highest = Math.max(...rooms.map((room) => room.grossBookings));
  const money = moneyFormatFor(highest);
  return (
    <ol className="grid gap-3.5">
      {rooms.map((room) => {
        const share = highest > 0 ? (room.grossBookings / highest) * 100 : 0;
        return (
          <li key={room.listingId}>
            <Link
              to="/rooms/$id"
              params={{ id: room.listingId }}
              className="block truncate text-sm underline decoration-transparent underline-offset-[3px] hover:decoration-ink"
            >
              {room.title}
            </Link>
            {/* The right margin keeps room for the longest bar's label. */}
            <div className="relative mt-1.5 mr-16 h-3">
              <div className="h-full rounded-r-[4px] bg-slot1" style={{ width: `${share}%` }} />
              <span
                className="absolute top-1/2 -translate-y-1/2 pl-2 text-sm leading-none whitespace-nowrap"
                style={{ left: `${share}%` }}
              >
                {money(room.grossBookings)}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
