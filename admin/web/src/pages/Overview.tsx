import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  bookingsQuery,
  incomeQuery,
  listedRoomsQuery,
  staysQuery,
  type AdminBooking,
  type IncomeReport,
  type Listing,
} from "../api/admin";
import { entriesQuery, LIVE_MS } from "../api/audit";
import { ChartPanel } from "../components/ChartPanel";
import { ColumnChart } from "../components/ColumnChart";
import { FeedContent, LiveLabel } from "../components/Feed";
import { Kpis } from "../components/Kpis";
import { Loaded } from "../components/Loaded";
import { LoadError } from "../components/LoadError";
import { NightHero } from "../components/NightHero";
import { NightTicks } from "../components/NightTicks";
import { Panel, sectionLinkClass } from "../components/Panel";
import { Photo } from "../components/Photo";
import { linkClass, Table, type Column } from "../components/Table";
import { cx } from "../lib/cx";
import { calendarDate } from "../lib/dates";
import { formatBucket, formatCount, formatMoney, formatStay, moneyFormatFor } from "../lib/format";
import { monthKpis, monthToDate } from "../lib/month";
import { fullestRooms, type Stay } from "../lib/occupancy";
import { plural } from "../lib/plural";
import { rangeOf } from "../lib/ranges";

const HAPPENING_NOW = 8;
const ARRIVALS = 6;
const FULLEST = 4;
const AHEAD = 30;

// The two columns of a row of sections: the wide one first, and the narrow one beside it when there's room.
const WIDE = "min-w-0 flex-[999_1_600px]";
const NARROW = "min-w-0 flex-[1_1_420px]";

// The marketplace tonight, the month so far, what is happening now, and the nights ahead.
export function Overview() {
  // Everything counts from the day the page opened.
  const [now] = useState(() => new Date());
  const today = calendarDate(now);
  const rooms = useQuery(listedRoomsQuery());
  return (
    <>
      <h1 className="sr-only">Overview</h1>
      <NightHero rooms={rooms} today={today} />
      <MonthSoFar now={now} />
      <div className="flex flex-wrap gap-x-18 gap-y-12">
        <HappeningNow />
        <BookingValue now={now} />
      </div>
      <div className="flex flex-wrap gap-x-18 gap-y-12 pt-14">
        <ArrivingToday rooms={rooms.data} today={today} />
        <FullestRooms rooms={rooms} today={today} />
      </div>
    </>
  );
}

// This month's figures, against the same days of the month before.
function MonthSoFar({ now }: Readonly<{ now: Date }>) {
  const month = monthToDate(now);
  const current = useQuery(incomeQuery(month, "month"));
  const previous = useQuery(incomeQuery(month.previous, "month"));
  return (
    <div className="pt-10 pb-11">
      <Loaded query={current} what="this month's income">
        {(report) => (
          <Kpis label={`${month.name} so far`} items={monthKpis(report.totals, previous.data?.totals, month)} />
        )}
      </Loaded>
    </div>
  );
}

// The newest entries, read again every 5 seconds; what arrives slides in.
function HappeningNow() {
  const feed = useQuery({ ...entriesQuery({ limit: HAPPENING_NOW }), refetchInterval: LIVE_MS });
  return (
    <Panel
      title="Happening now"
      className={WIDE}
      pending={feed.isPending}
      actions={
        <div className="flex items-center gap-5">
          <LiveLabel>Live</LiveLabel>
          <Link to="/activity" className={sectionLinkClass}>
            View all activity
          </Link>
        </div>
      }
    >
      <FeedContent
        feed={feed.data}
        asOf={feed.dataUpdatedAt}
        live
        error={feed.error}
        onRetry={() => void feed.refetch()}
      />
    </Panel>
  );
}

// The last 12 months' booking value, this month in red.
function BookingValue({ now }: Readonly<{ now: Date }>) {
  const year = useQuery(incomeQuery(rangeOf("12m", now), "month"));
  return (
    <div className={NARROW}>
      <Loaded query={year} what="the booking value" title="Booking value">
        {(report) => <BookingValueChart report={report} />}
      </Loaded>
    </div>
  );
}

function BookingValueChart({ report }: Readonly<{ report: IncomeReport }>) {
  const months = report.series.map((bucket) => ({
    key: bucket.start,
    name: formatBucket(bucket.start, "month"),
    label: formatBucket(bucket.start, "month", { short: true }),
    value: bucket.grossBookings,
    bookings: bucket.confirmedBookings,
  }));
  const last = months.length - 1;
  const table = {
    columns: ["Month", "Booking value", "Bookings"],
    rows: months.map((month) => ({
      key: month.key,
      cells: [month.name, formatMoney(month.value, { cents: true }), formatCount(month.bookings)],
    })),
  };
  return (
    <ChartPanel title="Booking value" table={table}>
      <ColumnChart
        title="Booking value per month"
        columns={months}
        format={(amount) => formatMoney(amount, { compact: true })}
        tick={moneyFormatFor(Math.max(0, ...months.map((month) => month.value)))}
        highlight={last}
        readout={(i) => {
          const { name, value, bookings } = months[i];
          return `${name}${i === last ? " so far" : ""}: ${formatMoney(value, { compact: true })} from ${plural(bookings, "booking")}`;
        }}
      />
    </ChartPanel>
  );
}

// Today's confirmed check-ins: who, where, for how long and for how much.
function ArrivingToday({ rooms, today }: Readonly<{ rooms?: readonly Listing[]; today: string }>) {
  const arrivals = useQuery(bookingsQuery({ checkIn: today, status: "confirmed", limit: ARRIVALS }));
  const cityOf = new Map(rooms?.map((room) => [room.id, room.location.city]));
  const columns: readonly Column<AdminBooking>[] = [
    {
      header: "Guest",
      rowHeader: true,
      cell: (booking) => (
        <>
          <Link to="/bookings/$id" params={{ id: booking.id }} className={linkClass}>
            {booking.guestName}
          </Link>
          <span className="block text-small font-normal text-muted">
            {plural(booking.adults + booking.children, "guest")}, {plural(booking.nights, "night")}
          </span>
        </>
      ),
    },
    {
      header: "Room",
      cell: (booking) => (
        <>
          <Link to="/rooms/$id" params={{ id: booking.listingId }} className={linkClass}>
            {booking.listingTitle}
          </Link>
          <span className="block text-small text-muted">{cityOf.get(booking.listingId)}</span>
        </>
      ),
    },
    { header: "Stay", cell: (booking) => formatStay(booking.checkIn, booking.checkOut) },
    { header: "Total", numeric: true, cell: (booking) => formatMoney(booking.total) },
  ];
  const actions = (
    <Link to="/bookings" className={sectionLinkClass}>
      All bookings
    </Link>
  );
  return (
    <div className={WIDE}>
      <Loaded query={arrivals} what="today's arrivals" title="Arriving today">
        {(page) => (
          <Panel title="Arriving today" actions={actions}>
            <Table
              caption="Arriving today"
              columns={columns}
              rows={page.items}
              rowKey={(booking) => booking.id}
              empty="Nobody arrives today."
            />
            {page.total > page.items.length && (
              <p className="mt-3 text-muted">
                {page.items.length} of {formatCount(page.total)} arrivals.
              </p>
            )}
          </Panel>
        )}
      </Loaded>
    </div>
  );
}

type FullestRoomsProps = Readonly<{ rooms: UseQueryResult<readonly Listing[]>; today: string }>;

// The rooms with the most of the next 30 nights booked, each with its nights as ticks.
function FullestRooms({ rooms, today }: FullestRoomsProps) {
  const stays = useQuery(staysQuery(today, AHEAD));
  const actions = (
    <Link to="/rooms" className={sectionLinkClass}>
      All rooms
    </Link>
  );
  return (
    <div className={NARROW}>
      <Loaded query={rooms} waitsFor={[stays]} what="the rooms" title="Fullest next 30 nights">
        {(listed) => (
          <Panel title="Fullest next 30 nights" actions={actions}>
            {stays.data ? (
              <Fullest rooms={listed} stays={stays.data.stays} today={today} />
            ) : (
              <LoadError what="the nights ahead" error={stays.error} onRetry={() => void stays.refetch()} />
            )}
          </Panel>
        )}
      </Loaded>
    </div>
  );
}

function Fullest({
  rooms,
  stays,
  today,
}: Readonly<{ rooms: readonly Listing[]; stays: readonly Stay[]; today: string }>) {
  const fullest = fullestRooms(rooms, stays, today, AHEAD, FULLEST).filter(({ booked }) => booked > 0);
  if (fullest.length === 0) return <p className="py-3 text-muted">No nights are booked in the next 30 days.</p>;
  return (
    <ul className="grid grid-cols-1 gap-5 pt-3.5">
      {fullest.map(({ room, nights, booked }) => (
        <li key={room.id} className="flex items-center gap-[18px]">
          <Photo src={room.photos[0]} alt="" className="h-[84px] w-28 shrink-0 rounded-photo" />
          <div className="min-w-0 flex-1">
            <Link
              to="/rooms/$id"
              params={{ id: room.id }}
              className={cx("block truncate text-title font-semibold", linkClass)}
            >
              {room.title}
            </Link>
            <p className="text-small text-muted">
              {room.location.city}, {formatCount(booked)} of {AHEAD} nights booked
            </p>
            <NightTicks nights={nights} className="pt-2" />
          </div>
        </li>
      ))}
    </ul>
  );
}
