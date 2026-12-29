import { Link } from "@tanstack/react-router";
import type { AdminBooking } from "../api/admin";
import { formatDate, formatMoney, formatStay } from "../lib/format";
import { plural } from "../lib/plural";
import { StatusBadge } from "./StatusBadge";
import { linkClass, type Column } from "./Table";

// A list of bookings' columns; the guest's name opens the booking.

// Who, with their party and nights beneath: the row's header.
export const GUEST: Column<AdminBooking> = {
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
};

export const ROOM: Column<AdminBooking> = {
  header: "Room",
  cell: (booking) => (
    <Link to="/rooms/$id" params={{ id: booking.listingId }} className={linkClass}>
      {booking.listingTitle}
    </Link>
  ),
};

export const STAY: Column<AdminBooking> = {
  header: "Stay",
  cell: (booking) => formatStay(booking.checkIn, booking.checkOut),
};

export const TOTAL: Column<AdminBooking> = {
  header: "Total",
  numeric: true,
  cell: (booking) => formatMoney(booking.total, { cents: true }),
};

export const STATUS: Column<AdminBooking> = {
  header: "Status",
  cell: (booking) => <StatusBadge status={booking.status} />,
};

export const BOOKED: Column<AdminBooking> = {
  header: "Booked",
  cell: (booking) => formatDate(booking.createdAt),
};
