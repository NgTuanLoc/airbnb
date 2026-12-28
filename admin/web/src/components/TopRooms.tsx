import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { listingsQuery, type IncomeReport } from "../api/admin";
import { cx } from "../lib/cx";
import { moneyFormatFor } from "../lib/format";
import { plural } from "../lib/plural";
import { Panel } from "./Panel";
import { Photo } from "./Photo";
import { linkClass } from "./Table";

type Room = IncomeReport["topListings"][number];

type TopRoomsProps = Readonly<{ rooms: readonly Room[]; refreshing?: boolean }>;

// The rooms that grossed the most, in order, as cards with their photos (on a phone, rows with the photo beside): what
// each grossed, from how many bookings and nights.
export function TopRooms({ rooms, refreshing }: TopRoomsProps) {
  const ids = rooms.map((room) => room.listingId);
  const photos = useQuery({
    ...listingsQuery({ ids }),
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
    select: (page) => new Map(page.items.map((listing) => [listing.id, listing.photos[0]])),
  });
  const money = moneyFormatFor(Math.max(0, ...rooms.map((room) => room.grossBookings)));
  return (
    <Panel title="Top rooms by gross" refreshing={refreshing}>
      {rooms.length === 0 ? (
        <p className="py-3 text-muted">No confirmed bookings in this range.</p>
      ) : (
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-x-6 gap-y-5 pt-3.5 sm:gap-y-9">
          {rooms.map((room) => (
            <li key={room.listingId} className="flex min-w-0 items-center gap-4 sm:block">
              <Photo
                src={photos.data?.get(room.listingId)}
                alt=""
                className="aspect-[4/3] w-28 shrink-0 rounded-photo sm:w-full sm:rounded-card"
              />
              <div className="min-w-0">
                <Link
                  to="/rooms/$id"
                  params={{ id: room.listingId }}
                  className={cx("block truncate text-title font-semibold sm:pt-3", linkClass)}
                >
                  {room.title}
                </Link>
                <p className="text-muted">
                  {plural(room.confirmedBookings, "booking")}, {plural(room.nights, "night")}
                </p>
                <p className="font-semibold">{money(room.grossBookings)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
