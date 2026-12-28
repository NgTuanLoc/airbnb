import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { LayoutGrid, List, Star } from "lucide-react";
import { useId, useState } from "react";
import { listingsQuery, staysQuery, type Listing } from "../api/admin";
import { Loaded } from "../components/Loaded";
import { NightTicks } from "../components/NightTicks";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { Pager } from "../components/Pager";
import { Photo } from "../components/Photo";
import { ROOM_COLUMNS } from "../components/RoomColumns";
import { StatusBadge } from "../components/StatusBadge";
import { cx } from "../lib/cx";
import { calendarDate } from "../lib/dates";
import { formatMoney } from "../lib/format";
import { nightsBooked, staysByRoom } from "../lib/occupancy";
import { pillClass } from "../lib/pill";

const route = getRouteApi("/_console/rooms");

const AHEAD = 30;

const STATUSES = [
  { label: "All", status: undefined },
  { label: "Listed", status: "listed" },
  { label: "Unlisted", status: "unlisted" },
] as const;

const VIEWS = [
  { label: "Pictures", view: undefined, Icon: LayoutGrid },
  { label: "Table", view: "table", Icon: List },
] as const;

type RoomsPage = Readonly<{ items: readonly Listing[]; page: number; limit: number; total: number }>;

// Every room on the site, listed or not, 50 a page, as pictures or a table; a new search or status starts at the first
// page.
export function Rooms() {
  const { search, status, page, view } = route.useSearch();
  const navigate = route.useNavigate();
  const rooms = useQuery({ ...listingsQuery({ search, status, page }), placeholderData: keepPreviousData });
  const onPage = (next: number) => void navigate({ search: (prev) => ({ ...prev, page: next }) });
  return (
    <>
      <PageHeader title="Rooms" purpose="Every room on the site, listed or not" filters={<ViewToggle />} />
      <StatusPills />
      {view === "table" ? (
        <PagedTable
          query={rooms}
          caption="Rooms"
          columns={ROOM_COLUMNS}
          rowKey={(room) => room.id}
          empty="No rooms match."
          onPage={onPage}
        />
      ) : (
        <RoomCards query={rooms} onPage={onPage} />
      )}
    </>
  );
}

function ViewToggle() {
  const { view } = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <fieldset aria-label="View" className="flex min-w-0 gap-0.5 rounded-full bg-soft p-1">
      {VIEWS.map(({ label, view: value, Icon }) => (
        <button
          key={label}
          type="button"
          aria-pressed={view === value}
          onClick={() => void navigate({ search: (prev) => ({ ...prev, view: value }) })}
          className={cx(
            "flex h-11 cursor-pointer items-center gap-2 rounded-full px-[18px] font-semibold",
            view === value && "bg-paper",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </button>
      ))}
    </fieldset>
  );
}

// The statuses as pills; the current one keeps its page, another starts at the first.
function StatusPills() {
  return (
    <nav aria-label="Status" className="flex flex-wrap gap-2.5 pb-7">
      {STATUSES.map(({ label, status }) => (
        <Link
          key={label}
          from="/rooms"
          to="/rooms"
          search={(prev) => (prev.status === status ? prev : { ...prev, status, page: undefined })}
          activeOptions={{ exact: true }}
          activeProps={{ className: pillClass(true) }}
          inactiveProps={{ className: pillClass(false) }}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

type RoomCardsProps = Readonly<{ query: UseQueryResult<RoomsPage>; onPage: (page: number) => void }>;

// A page of rooms as photo cards, each with its next 30 nights once they're read.
function RoomCards({ query, onPage }: RoomCardsProps) {
  // The nights count from the day the page opened.
  const [today] = useState(() => calendarDate(new Date()));
  const stays = useQuery(staysQuery(today, AHEAD));
  const byRoom = stays.data && staysByRoom(stays.data.stays);
  return (
    <Loaded query={query} what="the rooms">
      {(list) => (
        <div
          aria-busy={query.isPlaceholderData}
          className={cx("transition-opacity", query.isPlaceholderData && "opacity-60")}
        >
          {list.items.length === 0 ? (
            <p className="py-3 text-muted">No rooms match.</p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-x-6 gap-y-9">
              {list.items.map((room) => (
                <li key={room.id} className="min-w-0">
                  <RoomCard room={room} nights={byRoom && nightsBooked(byRoom.get(room.id) ?? [], today, AHEAD)} />
                </li>
              ))}
            </ul>
          )}
          <Pager page={list.page} limit={list.limit} total={list.total} onPage={onPage} />
        </div>
      )}
    </Loaded>
  );
}

// A room as a card that opens it: the photo (and "Unlisted" over it), title, rating, where, the next 30 nights and
// the price.
function RoomCard({ room, nights }: Readonly<{ room: Listing; nights?: readonly boolean[] }>) {
  const titleId = useId();
  return (
    <article aria-labelledby={titleId} className="relative flex flex-col">
      <div className="relative">
        <Photo src={room.photos[0]} alt="" className="aspect-[4/3] w-full rounded-card" />
        {room.status !== "listed" && (
          <span className="absolute top-3.5 left-3.5">
            <StatusBadge status={room.status} />
          </span>
        )}
      </div>
      <div className="flex justify-between gap-3 pt-3.5">
        <h2 id={titleId} className="min-w-0 font-semibold">
          {/* The title's link covers the card: one stop for the keyboard, the whole card for the pointer. */}
          <Link
            to="/rooms/$id"
            params={{ id: room.id }}
            className="no-underline after:absolute after:inset-0 hover:underline hover:underline-offset-[3px]"
          >
            {room.title}
          </Link>
        </h2>
        <span className="flex flex-none items-center gap-1 font-medium">
          <Star aria-hidden="true" className="size-3.5 fill-current" />
          {room.reviewCount > 0 ? (
            <>
              <span className="sr-only">Rated </span>
              {room.rating.toFixed(1)}
            </>
          ) : (
            "New"
          )}
        </span>
      </div>
      <p className="text-small text-muted">
        {room.location.city}, {room.location.country}
      </p>
      {nights && <NightTicks nights={nights} className="pt-3 pb-1.5" />}
      <p className="flex justify-between gap-3 text-small">
        <span className="text-muted">{nights && `${nights.filter(Boolean).length} of ${AHEAD} nights booked`}</span>
        <span className="flex-none font-semibold">{formatMoney(room.pricePerNight)} a night</span>
      </p>
    </article>
  );
}
