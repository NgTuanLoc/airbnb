import { Link } from "@tanstack/react-router";
import type { Listing } from "../api/admin";
import { formatMoney, formatRating } from "../lib/format";
import { Photo } from "./Photo";
import { StatusBadge } from "./StatusBadge";
import { linkClass, type Column } from "./Table";

// A list of rooms' columns: a thumbnail beside the title that opens the room.
export const ROOM_COLUMNS: readonly Column<Listing>[] = [
  {
    header: "Room",
    cell: (room) => (
      <div className="flex items-center gap-3">
        <Photo src={room.photos[0]} alt="" className="h-10 w-[54px] shrink-0 rounded-[10px]" />
        <Link to="/rooms/$id" params={{ id: room.id }} className={`font-medium ${linkClass}`}>
          {room.title}
        </Link>
      </div>
    ),
  },
  {
    header: "City",
    cell: (room) => `${room.location.city}, ${room.location.country}`,
  },
  {
    header: "Per night",
    numeric: true,
    cell: (room) => formatMoney(room.pricePerNight),
  },
  {
    header: "Rating",
    numeric: true,
    cell: (room) => (
      <>
        {formatRating(room)}
        {room.reviewCount > 0 && <span className="text-muted"> ({room.reviewCount})</span>}
      </>
    ),
  },
  { header: "Status", cell: (room) => <StatusBadge status={room.status} /> },
];
