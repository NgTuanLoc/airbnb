import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { bookingsQuery, listingsQuery, type AdminBooking } from "../api/admin";
import { entriesQuery } from "../api/audit";
import { FactList } from "../components/FactList";
import { FeedContent } from "../components/Feed";
import { Loaded } from "../components/Loaded";
import { Missing } from "../components/Missing";
import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";
import { Photo } from "../components/Photo";
import { StatusBadge } from "../components/StatusBadge";
import { cx } from "../lib/cx";
import { calendarDate } from "../lib/dates";
import { formatDate, formatMoney, formatStay } from "../lib/format";
import { plural } from "../lib/plural";

const route = getRouteApi("/_console/bookings/$id");

// One booking: who and where, everything that happened to it with the trace of each step, and beside them where it
// stands and what it costs.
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
        back={{ to: "/bookings", label: "Bookings" }}
        title={`${booking.guestName} at ${booking.listingTitle}`}
        purpose={`${formatStay(booking.checkIn, booking.checkOut)}, booked ${formatDate(booking.createdAt)}`}
        filters={<StatusBadge status={booking.status} />}
      />
      <div className="flex flex-wrap items-start gap-x-14 gap-y-12">
        <div className="grid min-w-0 flex-[999_1_600px] gap-12">
          <div className="grid gap-x-14 gap-y-12 md:grid-cols-2">
            <Panel title="Guest">
              <FactList
                facts={[
                  [
                    "Name",
                    <Link key="guest" to="/accounts/$id" params={{ id: booking.guestId }}>
                      {booking.guestName}
                    </Link>,
                  ],
                  ["Email", booking.guestEmail],
                  ["Guests", guests(booking)],
                ]}
              />
            </Panel>
            <Panel title="Room">
              <FactList
                facts={[
                  [
                    "Room",
                    <Link key="room" to="/rooms/$id" params={{ id: booking.listingId }}>
                      {booking.listingTitle}
                    </Link>,
                  ],
                  [
                    "Host",
                    <Link key="host" to="/accounts/$id" params={{ id: booking.hostId }}>
                      The host's account
                    </Link>,
                  ],
                ]}
              />
            </Panel>
          </div>
          <Timeline id={booking.id} />
        </div>
        <Summary booking={booking} />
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

// The design's booking card: the room's photo, where the booking stands and what it costs.
function Summary({ booking }: Readonly<{ booking: AdminBooking }>) {
  const room = useQuery({ ...listingsQuery({ ids: [booking.listingId] }), select: (page) => page.items.at(0) });
  // Checked in or not as of the day the page opened.
  const [today] = useState(() => calendarDate(new Date()));
  return (
    <aside
      aria-label="Summary"
      className="top-6 min-w-0 flex-[1_1_380px] rounded-panel bg-panel px-5 pt-5 pb-6 [@media(min-height:880px)_and_(min-width:1000px)]:sticky"
    >
      <Photo src={room.data?.photos[0]} alt="" className="aspect-[16/10] w-full rounded-[18px]" />
      <div className="px-2 pt-5">
        <Steps steps={bookingSteps(booking, today)} />
        <Price booking={booking} />
      </div>
    </aside>
  );
}

type Step = Readonly<{ name: string; when?: string; done: boolean }>;

// Booked, then confirmed, checked in and checked out; or booked, then cancelled or declined.
function bookingSteps(booking: AdminBooking, today: string): Step[] {
  const booked = { name: "Booked", when: formatDate(booking.createdAt), done: true };
  if (booking.status === "cancelled") {
    return [
      booked,
      { name: "Cancelled", when: booking.cancelledAt ? formatDate(booking.cancelledAt) : undefined, done: true },
    ];
  }
  if (booking.status === "declined") return [booked, { name: "Declined", done: true }];
  const confirmed = booking.status === "confirmed";
  const arrived = confirmed && booking.checkIn <= today;
  const left = confirmed && booking.checkOut <= today;
  return [
    booked,
    { name: "Confirmed", done: confirmed },
    { name: arrived ? "Checked in" : "Checks in", when: formatDate(booking.checkIn), done: arrived },
    { name: left ? "Checked out" : "Checks out", when: formatDate(booking.checkOut), done: left },
  ];
}

// The steps down a line, amber up to the latest one done, which is the current step.
function Steps({ steps }: Readonly<{ steps: readonly Step[] }>) {
  const current = steps.findLastIndex((step) => step.done);
  return (
    <ol aria-label="Steps" className="pb-1.5">
      {steps.map((step, i) => (
        <li key={step.name} aria-current={i === current ? "step" : undefined} className="relative flex gap-3.5 pb-3.5">
          <span
            aria-hidden="true"
            className={cx(
              "relative z-10 mt-0.5 h-[18px] w-3.5 flex-none rounded-[4px] ring-4 ring-panel",
              step.done ? "bg-amber" : "bg-paper inset-ring-2 inset-ring-axis",
            )}
          />
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={cx("absolute top-3 -bottom-1 left-1.5 w-0.5", i < current ? "bg-amber" : "bg-line")}
            />
          )}
          <span
            className={cx(
              "flex flex-1 justify-between gap-3",
              step.done ? "text-ink" : "text-muted",
              i === current && "font-semibold",
            )}
          >
            <span>{step.name}</span>
            {step.when && (
              <>
                {" "}
                <span className="font-normal text-muted">{step.when}</span>
              </>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

// The nights, fees and total; and, once confirmed, what the host gets after the service fee.
function Price({ booking }: Readonly<{ booking: AdminBooking }>) {
  const titleId = useId();
  const money = (amount: number) => formatMoney(amount, { cents: true });
  const lines: [string, number][] = [
    [
      `${formatMoney(booking.nightlyPrice)} for ${plural(booking.nights, "night")}`,
      booking.nightlyPrice * booking.nights,
    ],
    ["Cleaning fee", booking.cleaningFee],
    ["Service fee", booking.serviceFee],
  ];
  const totals: [string, number][] = [["Total", booking.total]];
  if (booking.status === "confirmed") totals.push(["Host receives", booking.total - booking.serviceFee]);
  return (
    <section aria-labelledby={titleId} className="border-t border-line pt-4">
      <h2 id={titleId} className="sr-only">
        Price
      </h2>
      <dl className="grid gap-y-1.5 font-figures tabular-nums">
        {lines.map(([term, amount]) => (
          <div key={term} className="flex justify-between gap-4">
            <dt className="text-muted">{term}</dt>
            <dd>{money(amount)}</dd>
          </div>
        ))}
        {totals.map(([term, amount], i) => (
          <div
            key={term}
            className={cx("flex justify-between gap-4 font-semibold", i === 0 && "mt-2 border-t border-line pt-3")}
          >
            <dt>{term}</dt>
            <dd>{money(amount)}</dd>
          </div>
        ))}
      </dl>
    </section>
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
