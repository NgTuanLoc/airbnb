import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LoadError } from "./LoadError";
import { Panel } from "./Panel";

type LoadedProps<T> = Readonly<{
  query: UseQueryResult<T>;
  // Other queries the content shows, so it doesn't fill in piece by piece.
  waitsFor?: readonly UseQueryResult<unknown>[];
  // What the query reads, for the error: "the income".
  what: string;
  // The panel's title while it loads or fails.
  title?: string;
  children: (data: T) => ReactNode;
}>;

// A query's content once it has an answer: a panel of skeleton rows until the first one, and what went wrong if none
// came.
export function Loaded<T>({ query, waitsFor = [], what, title, children }: LoadedProps<T>) {
  if (query.isPending || waitsFor.some((other) => other.isPending)) return <Panel title={title} pending />;
  if (query.data === undefined) {
    return (
      <Panel title={title}>
        <LoadError what={what} error={query.error} onRetry={() => void query.refetch()} />
      </Panel>
    );
  }
  return children(query.data);
}
