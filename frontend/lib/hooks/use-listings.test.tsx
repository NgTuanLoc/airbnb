import { describe, expect, test, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useListings } from "./use-listings";
import * as api from "@/lib/api-client/listings";
import type { ListingPage } from "@/lib/repositories/listing-repository";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

const sample: Listing = {
  ...LISTING_DEFAULTS,
  id: "l1", title: "Cabin", location: { city: "Aspen", country: "USA", lat: 39, lng: -106 },
  photos: ["x"], pricePerNight: 220, rating: 4.9, reviewCount: 10, isGuestFavorite: true, hostId: "h1", category: "Cabins",
  description: "A lovely place to stay.",
  propertyType: "Entire home",
  maxGuests: 4,
  bedrooms: 2,
  beds: 2,
  baths: 1,
  amenities: ["Wifi", "Kitchen"],
};

const page = (ids: string[], total: number): ListingPage => ({ listings: ids.map((id) => ({ ...sample, id })), total });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => vi.restoreAllMocks());

describe("useListings", () => {
  test("asks for the category's first 24 places", async () => {
    const spy = vi.spyOn(api, "fetchListings").mockResolvedValue(page(["l1"], 1));
    const { result } = renderHook(() => useListings("Beachfront"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(spy).toHaveBeenCalledWith("Beachfront", 1, 24);
    expect(result.current.data?.pages).toEqual([page(["l1"], 1)]);
    expect(result.current.hasNextPage).toBe(false);
  });

  test("fetchNextPage asks for the next 24 while there are more", async () => {
    const first = page(Array.from({ length: 24 }, (_, i) => `l${i}`), 30);
    const second = page(["l24", "l25", "l26", "l27", "l28", "l29"], 30);
    const spy = vi.spyOn(api, "fetchListings").mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const { result } = renderHook(() => useListings(), { wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(() => result.current.fetchNextPage());

    expect(spy).toHaveBeenLastCalledWith("All", 2, 24);
    await waitFor(() => expect(result.current.data?.pages).toEqual([first, second]));
    expect(result.current.hasNextPage).toBe(false);
  });

  test("a page loaded by scrolling takes 600 ms at least, so its loading row shows rather than flashing by", async () => {
    vi.spyOn(api, "fetchListings")
      .mockResolvedValueOnce(page(Array.from({ length: 24 }, (_, i) => `l${i}`), 30))
      .mockResolvedValueOnce(page(["l24"], 30));
    const { result } = renderHook(() => useListings(), { wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    const started = performance.now();
    await act(() => result.current.fetchNextPage());

    expect(performance.now() - started).toBeGreaterThanOrEqual(590);
  });

  test("keeps previous data while a new category query is fetching", async () => {
    const first = page(["a"], 1);
    const second = page(["b"], 1);
    const spy = vi.spyOn(api, "fetchListings").mockResolvedValueOnce(first).mockResolvedValueOnce(second);

    const { result, rerender } = renderHook(({ c }) => useListings(c), {
      wrapper,
      initialProps: { c: "All" },
    });
    await waitFor(() => expect(result.current.data?.pages).toEqual([first]));

    rerender({ c: "Cabins" });
    // Immediately after switching keys, previous data is retained as placeholder.
    expect(result.current.data?.pages).toEqual([first]);
    expect(result.current.isPlaceholderData).toBe(true);

    await waitFor(() => expect(result.current.data?.pages).toEqual([second]));
    expect(result.current.isPlaceholderData).toBe(false);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
