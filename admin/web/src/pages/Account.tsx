import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { accountsQuery, bookingsQuery, listingsQuery, type AdminAccount, type AdminBooking } from "../api/admin";
import { entriesQuery } from "../api/audit";
import { Avatar } from "../components/Avatar";
import { ROOM, STATUS, TOTAL } from "../components/BookingColumns";
import { FactList } from "../components/FactList";
import { FeedContent } from "../components/Feed";
import { Loaded } from "../components/Loaded";
import { Missing } from "../components/Missing";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { ROOM_COLUMNS } from "../components/RoomColumns";
import { Panel } from "../components/Panel";
import { linkClass, type Column } from "../components/Table";
import { formatSignInMethods } from "../lib/accounts";
import { formatDate, formatStay } from "../lib/format";

const route = getRouteApi("/_console/accounts/$id");

const ACTIVITY = 20;

// The stay opens the booking: the guest is this account.
const STAY: Column<AdminBooking> = {
  header: "Stay",
  cell: (booking) => (
    <Link to="/bookings/$id" params={{ id: booking.id }} className={`font-medium ${linkClass}`}>
      {formatStay(booking.checkIn, booking.checkOut)}
    </Link>
  ),
};

const STAY_COLUMNS = [STAY, ROOM, TOTAL, STATUS];

// One account: who it is, its stays as a guest, its rooms as a host, and what it did on the site.
export function Account() {
  const { id } = route.useParams();
  const account = useQuery({ ...accountsQuery({ ids: [id] }), select: (page) => page.items.at(0) ?? null });
  return (
    <Loaded query={account} what="the account">
      {(found) => (found ? <AccountPage account={found} /> : <Missing what="account" to="/accounts" />)}
    </Loaded>
  );
}

function AccountPage({ account }: Readonly<{ account: AdminAccount }>) {
  const [staysPage, setStaysPage] = useState(1);
  const [roomsPage, setRoomsPage] = useState(1);
  const stays = useQuery({
    ...bookingsQuery({ guestId: account.id, page: staysPage }),
    placeholderData: keepPreviousData,
  });
  const rooms = useQuery({
    ...listingsQuery({ hostId: account.id, page: roomsPage }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader back={{ to: "/accounts", label: "Accounts" }} title={account.name} purpose={account.email} />
      <div className="flex flex-wrap items-start gap-x-14 gap-y-12">
        <div className="grid min-w-0 flex-[999_1_600px] gap-12">
          <PagedTable
            query={stays}
            caption="Bookings as a guest"
            titled
            columns={STAY_COLUMNS}
            rowKey={(booking) => booking.id}
            empty="No bookings as a guest."
            onPage={setStaysPage}
          />
          <PagedTable
            query={rooms}
            caption="Rooms as a host"
            titled
            columns={ROOM_COLUMNS}
            rowKey={(room) => room.id}
            empty="No rooms as a host."
            onPage={setRoomsPage}
          />
          <Activity id={account.id} />
        </div>
        <About account={account} />
      </div>
    </>
  );
}

// Who it is, beside the lists: their initials, email, when they joined and how they sign in.
function About({ account }: Readonly<{ account: AdminAccount }>) {
  return (
    <Panel
      title="Account"
      tone="soft"
      className="top-6 min-w-0 flex-[1_1_380px] [@media(min-height:880px)_and_(min-width:1000px)]:sticky"
    >
      <Avatar id={account.id} name={account.name} className="mt-4 mb-5 size-[72px] text-heading" />
      <FactList
        facts={[
          ["Email", account.email],
          ["Joined", formatDate(account.joinedAt)],
          ["Signs in with", formatSignInMethods(account.signInMethods)],
        ]}
      />
    </Panel>
  );
}

// What the account did, newest first.
function Activity({ id }: Readonly<{ id: string }>) {
  const activity = useQuery(entriesQuery({ actorId: id, limit: ACTIVITY }));
  return (
    <Panel title="Activity" pending={activity.isPending}>
      <FeedContent
        feed={activity.data}
        asOf={activity.dataUpdatedAt}
        error={activity.error}
        onRetry={() => void activity.refetch()}
      />
    </Panel>
  );
}
