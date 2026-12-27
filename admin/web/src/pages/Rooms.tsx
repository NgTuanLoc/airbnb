import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useCallback } from "react";
import { listingsQuery } from "../api/admin";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { ROOM_COLUMNS } from "../components/RoomColumns";
import { SearchBox } from "../components/SearchBox";
import { Select } from "../components/Select";

const route = getRouteApi("/_console/rooms");

const STATUSES = [
  { value: "", label: "All statuses" },
  { value: "listed", label: "Listed" },
  { value: "unlisted", label: "Unlisted" },
] as const;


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
      <PagedTable
        query={rooms}
        caption="Rooms"
        columns={ROOM_COLUMNS}
        rowKey={(room) => room.id}
        empty="No rooms match."
        onPage={(next) => void navigate({ search: (prev) => ({ ...prev, page: next }) })}
      />
    </>
  );
}
