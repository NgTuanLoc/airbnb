import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { bookingsQuery } from "../api/admin";
import { BOOKED, GUEST, ROOM, STATUS, STAY, TOTAL } from "../components/BookingColumns";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { PillCount } from "../components/Pills";
import { pillClass } from "../lib/pill";

const route = getRouteApi("/_console/bookings");

const STATUSES = [
  { label: "All", status: undefined },
  { label: "Pending", status: "pending" },
  { label: "Confirmed", status: "confirmed" },
  { label: "Declined", status: "declined" },
  { label: "Cancelled", status: "cancelled" },
] as const;

const COLUMNS = [GUEST, ROOM, STAY, STATUS, TOTAL, BOOKED];

// Every booking, newest first, 50 a page; a new search or status starts at the first page.
export function Bookings() {
  const { search, status, page } = route.useSearch();
  const navigate = route.useNavigate();
  const bookings = useQuery({ ...bookingsQuery({ search, status, page }), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title="Bookings" purpose="Every stay asked for, and what became of it" />
      <StatusPills />
      <PagedTable
        query={bookings}
        caption="Bookings"
        columns={COLUMNS}
        rowKey={(booking) => booking.id}
        empty="No bookings match."
        onPage={(next) => void navigate({ search: (prev) => ({ ...prev, page: next }) })}
      />
    </>
  );
}

// The statuses as pills, each with how many bookings match the search; the current one keeps its page, another starts
// at the first.
// ponytail: a read of one booking per status for its count; ask the API for the counts in one if it shows.
function StatusPills() {
  const { search, status: current } = route.useSearch();
  const counts = useQueries({
    queries: STATUSES.map(({ status }) => ({
      ...bookingsQuery({ search, status, limit: 1 }),
      placeholderData: keepPreviousData,
    })),
  });
  return (
    <nav aria-label="Status" className="flex flex-wrap gap-2.5 pb-5">
      {STATUSES.map(({ label, status }, i) => (
        <Link
          key={label}
          from="/bookings"
          to="/bookings"
          search={(prev) => (prev.status === status ? prev : { ...prev, status, page: undefined })}
          activeOptions={{ exact: true }}
          activeProps={{ className: pillClass(true) }}
          inactiveProps={{ className: pillClass(false) }}
        >
          {label} <PillCount count={counts[i].data?.total} current={status === current} />
        </Link>
      ))}
    </nav>
  );
}
