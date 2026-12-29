import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { accountsQuery, type AdminAccount } from "../api/admin";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { linkClass, type Column } from "../components/Table";
import { formatSignInMethods } from "../lib/accounts";
import { formatDate } from "../lib/format";

const route = getRouteApi("/_console/accounts");

const COLUMNS: readonly Column<AdminAccount>[] = [
  // Who, by their initials, name and email: the row's header.
  {
    header: "Name",
    rowHeader: true,
    cell: (account) => (
      <span className="flex items-center gap-3.5">
        <Avatar id={account.id} name={account.name} />
        <span className="min-w-0">
          <Link to="/accounts/$id" params={{ id: account.id }} className={linkClass}>
            {account.name}
          </Link>
          <span className="block text-small font-normal text-muted">{account.email}</span>
        </span>
      </span>
    ),
  },
  { header: "Joined", cell: (account) => formatDate(account.joinedAt) },
  { header: "Signs in with", cell: (account) => formatSignInMethods(account.signInMethods) },
];

// Every account, guests and hosts alike, 50 a page.
export function Accounts() {
  const { search, page } = route.useSearch();
  const navigate = route.useNavigate();
  const accounts = useQuery({ ...accountsQuery({ search, page }), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title="Accounts" purpose="Everyone with an account, guests and hosts alike" />
      <PagedTable
        query={accounts}
        caption="Accounts"
        columns={COLUMNS}
        rowKey={(account) => account.id}
        empty="No accounts match."
        onPage={(next) => void navigate({ search: (prev) => ({ ...prev, page: next }) })}
      />
    </>
  );
}
