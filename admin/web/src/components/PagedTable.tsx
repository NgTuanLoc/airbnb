import type { UseQueryResult } from "@tanstack/react-query";
import { Loaded } from "./Loaded";
import { Pager } from "./Pager";
import { Panel } from "./Panel";
import { Table, type Column } from "./Table";

type PageOf<T> = Readonly<{ items: readonly T[]; page: number; limit: number; total: number }>;

type PagedTableProps<T> = Readonly<{
  query: UseQueryResult<PageOf<T>>;
  // What the list is: "Rooms", the panel's title when `titled`, and the table's caption.
  caption: string;
  titled?: boolean;
  columns: readonly Column<T>[];
  rowKey: (row: T) => string;
  empty: string;
  onPage: (page: number) => void;
}>;

// A page of a list in a panel, with its pager; dimmed while the next page loads.
export function PagedTable<T>({ query, caption, titled, columns, rowKey, empty, onPage }: PagedTableProps<T>) {
  const title = titled ? caption : undefined;
  return (
    <Loaded query={query} what={`the ${caption.toLowerCase()}`} title={title}>
      {(list) => (
        <Panel title={title} refreshing={query.isPlaceholderData}>
          <Table caption={caption} columns={columns} rows={list.items} rowKey={rowKey} empty={empty} />
          <Pager page={list.page} limit={list.limit} total={list.total} onPage={onPage} />
        </Panel>
      )}
    </Loaded>
  );
}
