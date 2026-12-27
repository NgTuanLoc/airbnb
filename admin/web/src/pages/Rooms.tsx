import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback } from "react";
import { listingsQuery, type Listing } from "../api/admin";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { Pager } from "../components/Pager";
import { Panel } from "../components/Panel";
import { SearchBox } from "../components/SearchBox";
import { Select } from "../components/Select";
import { StatusBadge } from "../components/StatusBadge";
import { linkClass, Table, type Column } from "../components/Table";
import { formatMoney } from "../lib/format";

const route = getRouteApi("/_console/rooms");

const STATUSES = [
  { value: "", label: "All statuses" },
  { value: "listed", label: "Listed" },
  { value: "unlisted", label: "Unlisted" },
] as const;

const COLUMNS: readonly Column<Listing>[] = [
  {
    header: "Room",
    cell: (room) => (
      <div className="flex items-center gap-3">
        <img src={room.photos[0]} alt="" className="h-9 w-12 shrink-0 rounded-md bg-canvas object-cover" />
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
        {room.rating.toFixed(1)} <span className="text-slate">({room.reviewCount})</span>
      </>
    ),
  },
  { header: "Status", cell: (room) => <StatusBadge status={room.status} /> },
];

// Every room on the site, listed or not, 50 a page; a new search or status starts at the first page.
export function Rooms() {
  const { search, status, page } = route.useSearch();
  const navigate = route.useNavigate();
  const rooms = useQuery({
    ...listingsQuery({ search, status, page }),
    placeholderData: keepPreviousData,
  });
  const onSearch = useCallback(
    (value: string | undefined) =>
      void navigate({
        search: (prev) => ({ ...prev, search: value, page: 1 }),
      }),
    [navigate],
  );

  return (
    <>
      <PageHeader
        title="Rooms"
        purpose="Every room on the site, listed or not"
        filters={
          <>
            <SearchBox label="Search rooms" value={search} onSearch={onSearch} />
            <Select
              label="Status"
              value={status ?? ""}
              options={STATUSES}
              onChange={(value) =>
                void navigate({
                  search: (prev) => ({
                    ...prev,
                    status: value || undefined,
                    page: 1,
                  }),
                })
              }
            />
          </>
        }
      />
      <Loaded query={rooms} what="the rooms">
        {(list) => (
          <Panel refreshing={rooms.isPlaceholderData}>
            <Table
              caption="Rooms"
              columns={COLUMNS}
              rows={list.items}
              rowKey={(room) => room.id}
              empty="No rooms match."
            />
            <Pager
              page={list.page}
              limit={list.limit}
              total={list.total}
              onPage={(next) => void navigate({ search: (prev) => ({ ...prev, page: next }) })}
            />
          </Panel>
        )}
      </Loaded>
    </>
  );
}
