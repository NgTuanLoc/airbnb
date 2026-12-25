import { useInfiniteQuery, keepPreviousData, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import { fetchListings } from "@/lib/api-client/listings";
import type { ListingPage } from "@/lib/repositories/listing-repository";

/** How many places a page holds. */
export const PLACES_AT_ONCE = 24;
// A page loaded by scrolling keeps its loading row up this long at least: the API often answers at once, and a row that
// flashes by reads as a glitch rather than as loading.
const LOADING_ROW_MS = 600;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A category's places, 24 at a time: `fetchNextPage` adds the next 24 while `hasNextPage`. */
export function useListings(category = "All"): UseInfiniteQueryResult<InfiniteData<ListingPage, number>> {
  return useInfiniteQuery({
    queryKey: ["listings", category],
    queryFn: async ({ pageParam }) => {
      const page = fetchListings(category, pageParam, PLACES_AT_ONCE);
      if (pageParam === 1) return page;
      const [loaded] = await Promise.all([page, wait(LOADING_ROW_MS)]);
      return loaded;
    },
    initialPageParam: 1,
    // Pages by offset: the next one starts where the pages so far end, if that's short of the total.
    getNextPageParam: (last, pages) => (pages.length * PLACES_AT_ONCE < last.total ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}
