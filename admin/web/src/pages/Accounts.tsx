import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback } from "react";
import { accountsQuery, type AdminAccount } from "../api/admin";
import { PageHeader } from "../components/PageHeader";
import { PagedTable } from "../components/PagedTable";
import { SearchBox } from "../components/SearchBox";
import { linkClass, type Column } from "../components/Table";
import { formatSignInMethods } from "../lib/accounts";
import { formatDate } from "../lib/format";

const route = getRouteApi("/_console/accounts");

const COLUMNS: readonly Column<AdminAccount>[] = [
  {
    header: "Name",
    cell: (account) => (
      <Link to="/accounts/$id" params={{ id: account.id }} className={`font-medium ${linkClass}`}>
        {account.name}
      </Link>
    ),
  },
  { header: "Email", cell: (account) => account.email },
  { header: "Joined", cell: (account) => formatDate(account.joinedAt) },
  { header: "Signs in with", cell: (account) => formatSignInMethods(account.signInMethods) },
];

// Every account, guests and hosts alike, 50 a page.
export function Accounts() {
  const { search, page } = route.useSearch();
  const navigate = route.useNavigate();
  const accounts = useQuery({ ...accountsQuery({ search, page }), placeholderData: keepPreviousData });
  const onSearch = useCallback(
    (value: string | undefined) => void navigate({ search: (prev) => ({ ...prev, search: value, page: 1 }) }),
    [navigate],
  );

  return (
    <>
      <PageHeader
        title="Accounts"
        purpose="Everyone with an account, guests and hosts alike"
        filters={<SearchBox label="Search accounts" value={search} onSearch={onSearch} />}
      />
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
