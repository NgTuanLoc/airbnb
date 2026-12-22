import type { AppRepositories } from "@/lib/repositories";
import { combineHosts, combineListings } from "./combined";
import { mockBookingRepository } from "./mock-booking-repository";
import { mockCityRepository } from "./mock-city-repository";
import { mockExperienceRepository } from "./mock-experience-repository";
import { mockHostListingRepository } from "./mock-host-listing-repository";
import { mockHostProfileRepository } from "./mock-host-profile-repository";
import { mockHostRepository } from "./mock-host-repository";
import { mockListingRepository } from "./mock-listing-repository";
import { mockListingViewsRepository } from "./mock-listing-views-repository";
import { mockReviewRepository } from "./mock-review-repository";
import { mockServiceRepository } from "./mock-service-repository";
import { mockWishlistRepository } from "./mock-wishlist-repository";

// The app's repositories in memory, standing in for @/lib/repositories in every unit test (vitest.setup.ts). Host
// listings and host profiles join the catalog, as they do in the API.
const repositories: AppRepositories = {
  listings: combineListings(mockListingRepository, mockHostListingRepository),
  experiences: mockExperienceRepository,
  services: mockServiceRepository,
  hosts: combineHosts(mockHostRepository, mockHostProfileRepository),
  reviews: mockReviewRepository,
  cities: mockCityRepository,
  wishlists: mockWishlistRepository,
  bookings: mockBookingRepository,
  hostListings: mockHostListingRepository,
  listingViews: mockListingViewsRepository,
};

export function getRepositories(): AppRepositories {
  return repositories;
}
