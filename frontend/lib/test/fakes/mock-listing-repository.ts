import type { Listing } from "@/lib/types";
import { listings } from "@/lib/test/fixtures/listings";
import type { ListingFilters, ListingRepository } from "@/lib/repositories/listing-repository";
import { matchesFilters } from "@/lib/test/fakes/match-listing";

/** The fixture catalog; `combineListings` adds host listings and pages through both. */
export const mockListingRepository: Omit<ListingRepository, "findPage"> = {
  findAll(filters?: ListingFilters): Promise<Listing[]> {
    return Promise.resolve(listings.filter((listing) => matchesFilters(listing, filters)));
  },

  findById(id: string): Promise<Listing | null> {
    return Promise.resolve(listings.find((l) => l.id === id) ?? null);
  },
};
