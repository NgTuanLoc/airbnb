import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { dailyQuery, getNamedEntries, LIVE_MS, type NamedEntries } from "../api/audit";
import { ActivityPerDay } from "../components/ActivityPerDay";
import { FeedContent, LiveLabel } from "../components/Feed";
import { Loaded } from "../components/Loaded";
import { PageHeader } from "../components/PageHeader";
import { Panel } from "../components/Panel";
import { subjectTypeOf, type Category, type Names } from "../lib/activity";
import { pillClass } from "../lib/pill";
import { rangeOf } from "../lib/ranges";

const route = getRouteApi("/_console/activity");

const PAGE_SIZE = 50;

const tabs: readonly { label: string; category?: Category }[] = [
  { label: "All" },
  { label: "Accounts", category: "accounts" },
  { label: "Rooms", category: "rooms" },
  { label: "Bookings", category: "bookings" },
];

// The last 30 days' activity per day, ending on the day the page opened.
function LastThirtyDays() {
  const [now] = useState(() => new Date());
  const daily = useQuery(dailyQuery(rangeOf("30d", now)));
  return (
    <Loaded query={daily} what="the activity per day" title="Activity per day">
      {(days) => <ActivityPerDay days={days} refreshing={false} />}
    </Loaded>
  );
}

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
    queryClient.setQueryData<InfiniteData<NamedEntries, string | undefined>>(
      queryKey,
      (data) => data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    );

  return (
    <>
      <PageHeader
        title="Activity"
        purpose="What people and the services do on the site, as it happens"
        filters={<CategoryTabs />}
      />
      <div className="mb-12">
        <LastThirtyDays />
      </div>
      <Panel
        actions={<LiveStatus live={live} onBackToNewest={backToNewest} />}
        pending={feed.isPending}
        refreshing={feed.isPlaceholderData}
      >
        {/* A new category starts its own feed: what it shows first isn't new. */}
        <FeedContent
          key={category ?? "all"}
          feed={{ entries: pages.flatMap((page) => page.entries), names: mergeNames(pages) }}
          live={live}
          asOf={feed.dataUpdatedAt}
          error={feed.error}
          onRetry={() => void feed.refetch()}
        />
        {feed.hasNextPage && (
          <button
            type="button"
            onClick={() => void feed.fetchNextPage()}
            disabled={feed.isFetchingNextPage}
            className="press mx-auto mt-6 flex h-11 cursor-pointer items-center rounded-full bg-mist px-6 font-semibold text-ink disabled:cursor-default disabled:text-muted"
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
    <nav aria-label="Categories" className="flex flex-wrap gap-2.5">
      {tabs.map(({ label, category }) => (
        <Link
          key={label}
          to="/activity"
          search={category ? { category } : {}}
          activeOptions={{ exact: true }}
          activeProps={{ className: pillClass(true) }}
          inactiveProps={{ className: pillClass(false) }}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function LiveStatus({ live, onBackToNewest }: Readonly<{ live: boolean; onBackToNewest: () => void }>) {
  if (live) return <LiveLabel>Live, every 5 seconds</LiveLabel>;
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-small text-muted">
      Paused while older entries are open{" "}
      <button
        type="button"
        onClick={onBackToNewest}
        className="min-h-11 cursor-pointer font-semibold text-ink underline underline-offset-[3px]"
      >
        Back to the newest
      </button>
    </p>
  );
}

// Every page's names together.
function mergeNames(pages: readonly NamedEntries[]): Names {
  return {
    accounts: new Map(pages.flatMap((page) => [...page.names.accounts])),
    listings: new Map(pages.flatMap((page) => [...page.names.listings])),
    bookings: new Map(pages.flatMap((page) => [...page.names.bookings])),
  };
}
