import { useInfiniteQuery, keepPreviousData, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import { fetchListings } from "@/lib/api-client/listings";
import type { ListingPage } from "@/lib/repositories/listing-repository";

const PLACES_AT_ONCE = 24;

/** A category's places, 24 at a time: `fetchNextPage` adds the next 24 while `hasNextPage`. */
export function useListings(category = "All"): UseInfiniteQueryResult<InfiniteData<ListingPage, number>> {
  return useInfiniteQuery({
    queryKey: ["listings", category],
    queryFn: ({ pageParam }) => fetchListings(category, pageParam, PLACES_AT_ONCE),
    initialPageParam: 1,
    // Pages by offset: the next one starts where the pages so far end, if that's short of the total.
    getNextPageParam: (last, pages) => (pages.length * PLACES_AT_ONCE < last.total ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}
