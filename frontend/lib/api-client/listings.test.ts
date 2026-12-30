import { afterEach, describe, expect, test, vi } from "vitest";
import { fetchListings } from "./listings";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

const sample: Listing = {
  ...LISTING_DEFAULTS,
  id: "l1",
  title: "Cabin",
  location: { city: "Aspen", country: "USA", lat: 39, lng: -106 },
  photos: ["https://example.com/p.jpg"],
  pricePerNight: 220,
  rating: 4.9,
  reviewCount: 10,
  isGuestFavorite: true,
  hostId: "h1",
  category: "Cabins",
  description: "A cozy cabin in the mountains.",
  propertyType: "Entire cabin",
  maxGuests: 4,
  bedrooms: 2,
  beds: 2,
  baths: 1,
  amenities: ["Wifi", "Kitchen"],
};

function mockFetch(body: unknown, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    json: async () => body,
  } as Response);
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchListings", () => {
  test("returns one page of validated listings, and how many there are in all", async () => {
    const f = mockFetch({ success: true, data: [sample], meta: { total: 30, page: 2, limit: 24 } });
    vi.stubGlobal("fetch", f);
    expect(await fetchListings("All", 2, 24)).toEqual({ listings: [sample], total: 30 });
    expect(f).toHaveBeenCalledWith("/api/listings?page=2&limit=24");
  });

  test("passes the category as a query param", async () => {
    const f = mockFetch({ success: true, data: [], meta: { total: 0, page: 1, limit: 24 } });
    vi.stubGlobal("fetch", f);
    await fetchListings("Beachfront", 1, 24);
    expect(f).toHaveBeenCalledWith("/api/listings?page=1&limit=24&category=Beachfront");
  });

  test("throws when the envelope reports failure", async () => {
    vi.stubGlobal("fetch", mockFetch({ success: false, error: "boom" }));
    await expect(fetchListings("All", 1, 24)).rejects.toThrow("boom");
  });

  test("throws when a listing fails schema validation", async () => {
    vi.stubGlobal("fetch", mockFetch({ success: true, data: [{ id: "x" }] }));
    await expect(fetchListings("All", 1, 24)).rejects.toThrow();
  });
});
