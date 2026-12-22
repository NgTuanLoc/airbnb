import type { ListingViewsRepository } from "@/lib/repositories/listing-views-repository";

/** Counts nothing, so pages show no view stats (tests stub `weekly` for them). */
export const mockListingViewsRepository: ListingViewsRepository = {
  weekly: () => Promise.resolve(null),
};
