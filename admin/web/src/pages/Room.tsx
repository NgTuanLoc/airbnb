import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { bookingsQuery, incomeQuery, listingsQuery, type Listing } from "../api/admin";
import { entriesQuery } from "../api/audit";
import { sessionQuery } from "../api/session";
import { FeedContent } from "../components/Feed";
import { Kpis } from "../components/Kpis";
import { Loaded } from "../components/Loaded";
import { Missing } from "../components/Missing";
import { PageHeader } from "../components/PageHeader";
import { Photo } from "../components/Photo";
import { GUEST, STATUS, STAY, TOTAL } from "../components/BookingColumns";
import { PagedTable } from "../components/PagedTable";
import { Panel } from "../components/Panel";
import { StatusBadge } from "../components/StatusBadge";
import { cx } from "../lib/cx";
import { formatCount, formatFigure, formatMoney } from "../lib/format";
import { plural } from "../lib/plural";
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
      {(found) => (found ? <RoomPage room={found} /> : <Missing what="room" to="/rooms" />)}
    </Loaded>
  );
}

function RoomPage({ room }: Readonly<{ room: Listing }>) {
  const session = useQuery(sessionQuery);
  return (
    <>
      <PageHeader
        back={{ to: "/rooms", label: "Rooms" }}
        title={room.title}
        purpose={`${room.location.city}, ${room.location.country}`}
        filters={
          session.data && (
            <a
              href={`${session.data.siteUrl}/rooms/${room.id}`}
              target="_blank"
              rel="noreferrer"
              className="press inline-flex h-11 items-center gap-2 rounded-full bg-mist px-5 font-semibold text-ink no-underline"
            >
              Open on the site
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          )
        }
      />
      <div className="flex flex-wrap items-start gap-x-14 gap-y-12">
        <div className="grid min-w-0 flex-[999_1_600px] gap-12">
          <Pictures room={room} />
          <About room={room} />
          <RoomIncome id={room.id} />
          <RoomBookings id={room.id} />
          <History id={room.id} />
        </div>
        <Facts room={room} />
      </div>
    </>
  );
}

// The photo large, and the photos small beneath: each shows itself above.
function Pictures({ room }: Readonly<{ room: Listing }>) {
  const [shown, setShown] = useState(0);
  const count = room.photos.length;
  if (count === 0) return null;
  return (
    <section aria-label="Pictures">
      {/* Keyed, so a photo that failed doesn't blank the next. */}
      <Photo
        key={room.photos[shown]}
        src={room.photos[shown]}
        alt={`${room.title}, photo ${shown + 1} of ${count}`}
        className="aspect-[1360/936] w-full rounded-panel"
      />
      {count > 1 && (
        <div className="grid grid-cols-5 gap-3 pt-3">
          {room.photos.map((photo, i) => (
            <button
              key={photo}
              type="button"
              aria-label={`Photo ${i + 1} of ${count}`}
              aria-pressed={i === shown}
              onClick={() => setShown(i)}
              className={cx(
                "cursor-pointer overflow-hidden rounded-2xl",
                i === shown && "ring-3 ring-ink ring-offset-2 ring-offset-paper",
              )}
            >
              <Photo src={photo} alt="" className="aspect-[1360/936] w-full" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// What the room's page tells guests: its words and its sizes.
function About({ room }: Readonly<{ room: Listing }>) {
  const titleId = useId();
  const sizes: [string, string][] = [
    ["Guests", formatCount(room.maxGuests)],
    ["Bedrooms", formatCount(room.bedrooms)],
    ["Beds", formatCount(room.beds)],
    ["Bathrooms", formatCount(room.baths)],
    ["Type", room.propertyType],
  ];
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="pb-2.5 text-heading font-semibold">
        What guests read
      </h2>
      {room.description && <p className="max-w-[66ch] text-lead leading-[1.65] text-pretty">{room.description}</p>}
      <dl className="flex flex-wrap gap-x-11 gap-y-5 pt-7">
        {sizes.map(([term, value]) => (
          <div key={term}>
            <dt className="text-muted">{term}</dt>
            <dd className="text-[20px] font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// What an operator checks at a glance, beside the rest.
function Facts({ room }: Readonly<{ room: Listing }>) {
  const facts: [string, ReactNode][] = [
    ["Status", <StatusBadge key="status" status={room.status} />],
    ["Per night", `${formatMoney(room.pricePerNight)} a night`],
    ["Rating", `${room.rating.toFixed(1)} (${plural(room.reviewCount, "review")})`],
    [
      "Host",
      <Link key="host" to="/accounts/$id" params={{ id: room.hostId }} className="font-semibold">
        The host's account
      </Link>,
    ],
  ];
  return (
    <Panel
      title="Facts"
      tone="soft"
      className="top-6 min-w-0 flex-[1_1_380px] [@media(min-height:880px)_and_(min-width:1000px)]:sticky"
    >
      <dl className="pt-2.5">
        {facts.map(([term, value]) => (
          <div key={term} className="flex items-center justify-between gap-4 border-t border-line py-3.5">
            <dt className="text-muted">{term}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

// Booking value, bookings and nights over the 90 days to the day the page opened.
function RoomIncome({ id }: Readonly<{ id: string }>) {
  const [span] = useState(() => rangeOf("90d", new Date()));
  const income = useQuery(incomeQuery(span, span.interval, id));
  return (
    <Loaded query={income} what="the room's income" title="Income, last 90 days">
      {({ totals }) => (
        <Panel title="Income, last 90 days">
          <Kpis
            items={[
              { label: "Booking value", value: formatFigure(totals.grossBookings, "money") },
              { label: "Bookings", value: formatFigure(totals.confirmedBookings, "count") },
              { label: "Nights booked", value: formatFigure(totals.nights, "count") },
            ]}
          />
        </Panel>
      )}
    </Loaded>
  );
}

const BOOKING_COLUMNS = [GUEST, STAY, TOTAL, STATUS];

function RoomBookings({ id }: Readonly<{ id: string }>) {
  const [page, setPage] = useState(1);
  const bookings = useQuery({
    ...bookingsQuery({ listingId: id, page }),
    placeholderData: keepPreviousData,
  });
  return (
    <PagedTable
      query={bookings}
      caption="Bookings"
      titled
      columns={BOOKING_COLUMNS}
      rowKey={(booking) => booking.id}
      empty="No bookings yet."
      onPage={setPage}
    />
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
