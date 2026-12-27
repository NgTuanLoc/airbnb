import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { bookingsQuery, type AdminBooking } from "../api/admin";
import { entriesQuery } from "../api/audit";
import { FeedContent } from "../components/Feed";
import { Loaded } from "../components/Loaded";
import { Missing } from "../components/Missing";
import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";
import { StatusBadge } from "../components/StatusBadge";
import { linkClass } from "../components/Table";
import { formatDate, formatMoney, formatStay } from "../lib/format";
import { plural } from "../lib/plural";

const route = getRouteApi("/_console/bookings/$id");

// One booking: what it costs, who and where, and everything that happened to it, with the trace of each step.
export function Booking() {
  const { id } = route.useParams();
  const booking = useQuery({ ...bookingsQuery({ ids: [id] }), select: (page) => page.items.at(0) ?? null });
  return (
    <Loaded query={booking} what="the booking">
      {(found) => (found ? <BookingPage booking={found} /> : <Missing what="booking" to="/bookings" />)}
    </Loaded>
  );
}

function BookingPage({ booking }: Readonly<{ booking: AdminBooking }>) {
  return (
    <>
      <PageHeader
        title={`${booking.guestName} at ${booking.listingTitle}`}
        purpose={`${formatStay(booking.checkIn, booking.checkOut)}, booked ${formatDate(booking.createdAt)}`}
        filters={<StatusBadge status={booking.status} />}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid gap-6">
          <Price booking={booking} />
          <Facts
            title="Guest"
            facts={[
              [
                "Name",
                <Link key="guest" to="/accounts/$id" params={{ id: booking.guestId }} className={linkClass}>
                  {booking.guestName}
                </Link>,
              ],
              ["Email", booking.guestEmail],
              ["Guests", guests(booking)],
            ]}
          />
          <Facts
            title="Room"
            facts={[
              [
                "Room",
                <Link key="room" to="/rooms/$id" params={{ id: booking.listingId }} className={linkClass}>
                  {booking.listingTitle}
                </Link>,
              ],
              [
                "Host",
                <Link key="host" to="/accounts/$id" params={{ id: booking.hostId }} className={linkClass}>
                  The host's account
                </Link>,
              ],
            ]}
          />
        </div>
        <Timeline id={booking.id} />
      </div>
    </>
  );
}

// "2 adults", "1 adult, 1 child".
function guests({ adults, children }: AdminBooking) {
  const people = [plural(adults, "adult")];
  if (children > 0) people.push(plural(children, "child", "children"));
  return people.join(", ");
}

function Price({ booking }: Readonly<{ booking: AdminBooking }>) {
  const money = (amount: number) => formatMoney(amount, { cents: true });
  const lines: [string, number][] = [
    [
      `${formatMoney(booking.nightlyPrice)} × ${plural(booking.nights, "night")}`,
      booking.nightlyPrice * booking.nights,
    ],
    ["Cleaning fee", booking.cleaningFee],
    ["Service fee", booking.serviceFee],
  ];
  return (
    <Panel title="Price">
      <dl className="grid grid-cols-[1fr_auto] gap-y-2.5 text-sm">
        {lines.map(([term, amount]) => (
          <div key={term} className="contents">
            <dt className="text-slate">{term}</dt>
            <dd className="text-right tabular-nums">{money(amount)}</dd>
          </div>
        ))}
        <div className="contents font-semibold">
          <dt className="border-t border-rule pt-2.5">Total</dt>
          <dd className="border-t border-rule pt-2.5 text-right tabular-nums">{money(booking.total)}</dd>
        </div>
      </dl>
    </Panel>
  );
}

function Facts({ title, facts }: Readonly<{ title: string; facts: [string, ReactNode][] }>) {
  return (
    <Panel title={title}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
        {facts.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-slate">{term}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function Timeline({ id }: Readonly<{ id: string }>) {
  const timeline = useQuery(entriesQuery({ subjectType: "booking", subjectId: id }));
  return (
    <Panel title="Timeline" pending={timeline.isPending}>
      <FeedContent
        feed={timeline.data}
        asOf={timeline.dataUpdatedAt}
        showsTraces
        error={timeline.error}
        onRetry={() => void timeline.refetch()}
      />
    </Panel>
  );
}
