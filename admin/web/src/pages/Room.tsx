import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { bookingsQuery, incomeQuery, listingsQuery, type AdminBooking, type Listing } from "../api/admin";
import { entriesQuery } from "../api/audit";
import { sessionQuery } from "../api/session";
import { FeedContent } from "../components/Feed";
import { KpiStrip } from "../components/KpiStrip";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { Pager } from "../components/Pager";
import { Panel } from "../components/Panel";
import { StatusBadge } from "../components/StatusBadge";
import { linkClass, Table, type Column } from "../components/Table";
import { formatMoney, formatStay } from "../lib/format";
import { CONFIRMED, GROSS, kpi, NIGHTS } from "../lib/income";
import { rangeOf } from "../lib/ranges";

const route = getRouteApi("/_console/rooms/$id");

const HISTORY = 20;

// One room: its photos and facts, what it earned in the last 90 days, its bookings and its history.
export function Room() {
  const { id } = route.useParams();
  const room = useQuery({
    ...listingsQuery({ ids: [id] }),
    select: (page) => page.items.at(0) ?? null,
  });
  return (
    <Loaded query={room} what="the room">
      {(found) => (found ? <RoomPage room={found} /> : <NoRoom />)}
    </Loaded>
  );
}

function NoRoom() {
  return (
    <>
      <PageHeader title="This room doesn't exist" purpose="It may have been deleted, or the link has a typo." />
      <Link to="/rooms" className="font-medium underline underline-offset-[3px]">
        Back to rooms
      </Link>
    </>
  );
}

function RoomPage({ room }: Readonly<{ room: Listing }>) {
  const session = useQuery(sessionQuery);
  return (
    <>
      <PageHeader
        title={room.title}
        purpose={`${room.location.city}, ${room.location.country}`}
        filters={
          session.data && (
            <a
              href={`${session.data.siteUrl}/rooms/${room.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-1.5 text-sm font-medium hover:bg-canvas"
            >
              Open on the site
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          )
        }
      />
      <div className="grid gap-6">
        <Photos room={room} />
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="grid gap-6">
            <Facts room={room} />
            <History id={room.id} />
          </div>
          <div className="grid gap-6">
            <RoomIncome id={room.id} />
            <RoomBookings id={room.id} />
          </div>
        </div>
      </div>
    </>
  );
}

const PHOTOS = 4;

function Photos({ room }: Readonly<{ room: Listing }>) {
  if (room.photos.length === 0) return null;
  return (
    <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {room.photos.slice(0, PHOTOS).map((photo, i) => (
        <li key={photo}>
          <img
            src={photo}
            alt={`${room.title}, ${i + 1} of ${room.photos.length}`}
            className="aspect-[4/3] w-full rounded-panel bg-canvas object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function Facts({ room }: Readonly<{ room: Listing }>) {
  const facts: [string, ReactNode][] = [
    ["Status", <StatusBadge key="status" status={room.status} />],
    ["Where", `${room.location.city}, ${room.location.country}`],
    ["Per night", formatMoney(room.pricePerNight)],
    ["Rating", `${room.rating.toFixed(1)} (${plural(room.reviewCount, "review")})`],
    ["Sleeps", plural(room.maxGuests, "guest")],
    ["Space", `${plural(room.bedrooms, "bedroom")}, ${plural(room.beds, "bed")}, ${plural(room.baths, "bath")}`],
    ["Type", room.propertyType],
    [
      "Host",
      <Link key="host" to="/accounts/$id" params={{ id: room.hostId }} className={linkClass}>
        The host's account
      </Link>,
    ],
  ];
  return (
    <Panel title="Facts">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
        {facts.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-slate">{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {room.description && <p className="mt-4 border-t border-rule pt-4 text-sm text-slate">{room.description}</p>}
    </Panel>
  );
}

function RoomIncome({ id }: Readonly<{ id: string }>) {
  const titleId = useId();
  // The 90 days end on the day the page opened.
  const [span] = useState(() => rangeOf("90d", new Date()));
  const income = useQuery(incomeQuery(span, span.interval, id));
  return (
    <section aria-labelledby={titleId} className="grid gap-3">
      <h2 id={titleId} className="text-md font-semibold tracking-tight">
        Income, last 90 days
      </h2>
      <Loaded query={income} what="the room's income">
        {(report) => <KpiStrip items={[GROSS, CONFIRMED, NIGHTS].map((m) => kpi(m, report, undefined))} versus="" />}
      </Loaded>
    </section>
  );
}

const BOOKING_COLUMNS: readonly Column<AdminBooking>[] = [
  {
    header: "Guest",
    cell: (booking) => (
      <Link to="/bookings/$id" params={{ id: booking.id }} className={`font-medium ${linkClass}`}>
        {booking.guestName}
      </Link>
    ),
  },
  {
    header: "Stay",
    cell: (booking) => <span className="whitespace-nowrap">{formatStay(booking.checkIn, booking.checkOut)}</span>,
  },
  {
    header: "Total",
    numeric: true,
    cell: (booking) => formatMoney(booking.total, { cents: true }),
  },
  {
    header: "Status",
    cell: (booking) => <StatusBadge status={booking.status} />,
  },
];

function RoomBookings({ id }: Readonly<{ id: string }>) {
  const [page, setPage] = useState(1);
  const bookings = useQuery({
    ...bookingsQuery({ listingId: id, page }),
    placeholderData: keepPreviousData,
  });
  return (
    <Loaded query={bookings} what="the room's bookings" title="Bookings">
      {(list) => (
        <Panel title="Bookings" refreshing={bookings.isPlaceholderData}>
          <Table
            caption="Bookings"
            columns={BOOKING_COLUMNS}
            rows={list.items}
            rowKey={(booking) => booking.id}
            empty="No bookings yet."
          />
          <Pager page={list.page} limit={list.limit} total={list.total} onPage={setPage} />
        </Panel>
      )}
    </Loaded>
  );
}

function History({ id }: Readonly<{ id: string }>) {
  const history = useQuery(entriesQuery({ subjectType: "listing", subjectId: id, limit: HISTORY }));
  return (
    <Panel title="History" pending={history.isPending}>
      <FeedContent
        feed={history.data}
        asOf={history.dataUpdatedAt}
        error={history.error}
        onRetry={() => void history.refetch()}
      />
    </Panel>
  );
}
