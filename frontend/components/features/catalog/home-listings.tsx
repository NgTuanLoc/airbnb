"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CATEGORIES } from "@/lib/types";
import { PLACES_AT_ONCE, useListings } from "@/lib/hooks/use-listings";
import { Button } from "@/components/design-system";
import { CategoryStrip } from "./category-strip";
import { PropertyGrid } from "./property-grid";

// How near the screen the end of the grid gets before the next places start loading: near enough that their loading row
// is seen.
const LOAD_AHEAD = "200px";

export function HomeListings() {
  const [active, setActive] = useState<string>("All");
  const { data, isLoading, isError, isPlaceholderData, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useListings(active);
  const listings = data?.pages.flatMap((page) => page.listings) ?? [];
  const end = useRef<HTMLDivElement>(null);
  // Not while anything loads (the next page, or a category's first), nor after a page failed: Try again asks again.
  const canLoadMore = hasNextPage && !isFetching && !isFetchNextPageError;

  // The next places load as the end of the grid nears the screen. Watching afresh after each page means a screen the
  // new places don't fill asks for the following ones too.
  useEffect(() => {
    const element = end.current;
    if (!element || !canLoadMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [canLoadMore, fetchNextPage]);

  return (
    <div className="flex flex-col gap-6">
      <CategoryStrip categories={CATEGORIES} active={active} onSelect={setActive} />
      {isError && !data ? (
        <p className="text-body-md text-error">Something went wrong loading places. Please try again.</p>
      ) : (
        <div className={cn("transition-opacity duration-200", isPlaceholderData && "opacity-60")}>
          <PropertyGrid
            listings={listings}
            isLoading={isLoading}
            isLoadingMore={isFetchingNextPage}
            pageSize={PLACES_AT_ONCE}
          />
          <div ref={end} />
        </div>
      )}
      <output className="sr-only">{isFetchingNextPage ? "Loading more places" : ""}</output>
      {/* While it asks again, the loading row stands in for the message. */}
      {isFetchNextPageError && !isFetchingNextPage && (
        <div className="flex flex-col items-center gap-3">
          <p role="alert" className="text-body-md text-error">{"Couldn't load more places."}</p>
          <Button variant="secondary" disabled={isFetching} onClick={() => void fetchNextPage()}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
