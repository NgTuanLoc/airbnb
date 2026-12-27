import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useCallback } from "react";
import { bookingsQuery } from "../api/admin";
import { BOOKED, GUEST, GUESTS, ROOM, STATUS, STAY, TOTAL } from "../components/BookingColumns";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { SearchBox } from "../components/SearchBox";
import { Select } from "../components/Select";

const route = getRouteApi("/_console/bookings");

const STATUSES = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "declined", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const COLUMNS = [GUEST, ROOM, STAY, GUESTS, TOTAL, STATUS, BOOKED];

// Every booking, newest first, 50 a page; a new search or status starts at the first page.
export function Bookings() {
  const { search, status, page } = route.useSearch();
  const navigate = route.useNavigate();
  const bookings = useQuery({ ...bookingsQuery({ search, status, page }), placeholderData: keepPreviousData });
  const onSearch = useCallback(
    (value: string | undefined) => void navigate({ search: (prev) => ({ ...prev, search: value, page: 1 }) }),
    [navigate],
  );

  return (
    <>
      <PageHeader
        title="Bookings"
        purpose="Every stay asked for, and what became of it"
        filters={
          <>
            <SearchBox label="Search bookings" value={search} onSearch={onSearch} />
            <Select
              label="Status"
              value={status ?? ""}
              options={STATUSES}
              onChange={(value) =>
                void navigate({ search: (prev) => ({ ...prev, status: value || undefined, page: 1 }) })
              }
            />
          </>
        }
      />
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
