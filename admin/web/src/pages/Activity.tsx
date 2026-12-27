import { keepPreviousData, useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { getNamedEntries, type NamedEntries } from "../api/audit";
import { Feed } from "../components/Feed";
import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";
import { subjectTypeOf, type Category, type Names } from "../lib/activity";

const route = getRouteApi("/_console/activity");

const PAGE_SIZE = 50;
const LIVE_MS = 5_000;

const tabs: readonly { label: string; category?: Category }[] = [
  { label: "All" },
  { label: "Accounts", category: "accounts" },
  { label: "Rooms", category: "rooms" },
  { label: "Bookings", category: "bookings" },
];

// The audit trail, live: the newest 50 entries every 5 seconds. Older pages page back from the oldest entry shown, and
// polling pauses while they're open (the list would shift under the operator).
export function Activity() {
  const { category } = route.useSearch();
  const queryClient = useQueryClient();
  const queryKey = ["feed", category ?? "all"];
  const feed = useInfiniteQuery({
    queryKey,
    queryFn: ({ client, pageParam }) =>
      getNamedEntries(client, {
        subjectType: category && subjectTypeOf(category),
        before: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.entries.length < PAGE_SIZE ? undefined : last.entries.at(-1)?.occurredAt),
    refetchInterval: (query) => ((query.state.data?.pages.length ?? 1) > 1 ? false : LIVE_MS),
    placeholderData: keepPreviousData,
  });
  const pages = feed.data?.pages ?? [];
  const live = pages.length <= 1;
  const backToNewest = () =>
    queryClient.setQueryData<InfiniteData<NamedEntries, string | undefined>>(queryKey, (data) =>
      data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    );

  return (
    <>
      <PageHeader
        title="Activity"
        purpose="What people and the services do on the site, as it happens"
        filters={<CategoryTabs />}
      />
      <Panel
        actions={<LiveStatus live={live} onBackToNewest={backToNewest} />}
        pending={feed.isPending}
        refreshing={feed.isPlaceholderData}
      >
        <FeedBody
          entries={pages.flatMap((page) => page.entries)}
          names={mergeNames(pages)}
          live={live}
          asOf={feed.dataUpdatedAt}
          feedKey={category ?? "all"}
          error={feed.error}
          onRetry={() => void feed.refetch()}
        />
        {feed.hasNextPage && (
          <button
            type="button"
            onClick={() => void feed.fetchNextPage()}
            disabled={feed.isFetchingNextPage}
            className="mt-4 w-full rounded-lg border border-rule px-4 py-2 text-sm font-medium hover:bg-canvas disabled:text-slate"
          >
            {feed.isFetchingNextPage ? "Loading older…" : "Load older"}
          </button>
        )}
      </Panel>
    </>
  );
}

function CategoryTabs() {
  return (
    <nav aria-label="Categories" className="flex rounded-lg border border-rule bg-paper p-0.5">
      {tabs.map(({ label, category }) => (
        <Link
          key={label}
          to="/activity"
          search={category ? { category } : {}}
          activeOptions={{ exact: true }}
          className="rounded-md px-3 py-1 text-sm"
          activeProps={{ className: "bg-canvas font-medium text-ink" }}
          inactiveProps={{ className: "text-slate hover:text-ink" }}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function LiveStatus({ live, onBackToNewest }: Readonly<{ live: boolean; onBackToNewest: () => void }>) {
  if (live) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate">
        <span aria-hidden="true" className="size-2 rounded-full bg-pulse motion-safe:animate-pulse" />
        Live, every 5 seconds
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm text-slate">
      Paused while older entries are open
      <button type="button" onClick={onBackToNewest} className="font-medium text-ink underline underline-offset-[3px]">
        Back to the newest
      </button>
    </p>
  );
}

type FeedBodyProps = Readonly<{
  entries: NamedEntries["entries"];
  names: Names;
  live: boolean;
  asOf: number;
  feedKey: string;
  error: Error | null;
  onRetry: () => void;
}>;

function FeedBody({ entries, names, live, asOf, feedKey, error, onRetry }: FeedBodyProps) {
  if (error && entries.length === 0) {
    return (
      <div className="grid justify-items-start gap-3">
        <p>Couldn't read the activity: {error.message}</p>
        <button type="button" onClick={onRetry} className="rounded-lg border border-rule px-3 py-1.5 text-sm font-medium">
          Try again
        </button>
      </div>
    );
  }
  if (entries.length === 0) return <p className="text-slate">Nothing yet. What happens on the site shows up here.</p>;
  // A new category starts its own feed: what it shows first isn't new.
  return <Feed key={feedKey} entries={entries} names={names} asOf={asOf} live={live} />;
}

// Every page's names together.
function mergeNames(pages: readonly NamedEntries[]): Names {
  return {
    accounts: new Map(pages.flatMap((page) => [...page.names.accounts])),
    listings: new Map(pages.flatMap((page) => [...page.names.listings])),
    bookings: new Map(pages.flatMap((page) => [...page.names.bookings])),
  };
}
