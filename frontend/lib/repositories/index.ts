import "server-only";
import { dataSource } from "../data-source";
import type { BookingRepository } from "./booking-repository";
import { combineHosts, combineListings } from "./combined";
import type { HostListingRepository } from "./host-listing-repository";
import type { HostProfileRepository } from "./host-profile-repository";
import { createHttpBookingRepository } from "./http/http-booking-repository";
import { createHttpHostListingRepository } from "./http/http-host-listing-repository";
import { createHttpListingViewsRepository } from "./http/http-listing-views-repository";
import { createHttpRepositories, type Repositories } from "./http/http-repositories";
import { createHttpWishlistRepository } from "./http/http-wishlist-repository";
import type { ListingViewsRepository } from "./listing-views-repository";
import { mockBookingRepository } from "./mock/mock-booking-repository";
import { mockCityRepository } from "./mock/mock-city-repository";
import { mockExperienceRepository } from "./mock/mock-experience-repository";
import { mockHostListingRepository } from "./mock/mock-host-listing-repository";
import { mockHostProfileRepository } from "./mock/mock-host-profile-repository";
import { mockHostRepository } from "./mock/mock-host-repository";
import { mockListingRepository } from "./mock/mock-listing-repository";
import { mockListingViewsRepository } from "./mock/mock-listing-views-repository";
import { mockReviewRepository } from "./mock/mock-review-repository";
import { mockServiceRepository } from "./mock/mock-service-repository";
import { mockWishlistRepository } from "./mock/mock-wishlist-repository";
import type { WishlistRepository } from "./wishlist-repository";

export type { Repositories };

export interface AppRepositories extends Repositories {
  wishlists: WishlistRepository;
  bookings: BookingRepository;
  hostListings: HostListingRepository;
  /** Mock mode only, where host profiles live here; the API makes one with a host's first listing. */
  hostProfiles?: HostProfileRepository;
  listingViews: ListingViewsRepository;
}

// Host listings and profiles live here in mock mode, so they join the mock catalog.
const mockRepositories: AppRepositories = {
  listings: combineListings(mockListingRepository, mockHostListingRepository),
  experiences: mockExperienceRepository,
  services: mockServiceRepository,
  hosts: combineHosts(mockHostRepository, mockHostProfileRepository),
  reviews: mockReviewRepository,
  cities: mockCityRepository,
  wishlists: mockWishlistRepository,
  bookings: mockBookingRepository,
  hostListings: mockHostListingRepository,
  hostProfiles: mockHostProfileRepository,
  listingViews: mockListingViewsRepository,
};

/**
 * The one switch between mock data and the backend, driven by `dataSource()`
 * (the server-only DATA_SOURCE flag, mock by default). Reads the env on every call.
 */
export function getRepositories(): AppRepositories {
  const source = dataSource();
  if (source.kind === "mock") return mockRepositories;
  return {
    ...createHttpRepositories(source.baseUrl),
    wishlists: createHttpWishlistRepository(source.baseUrl),
    bookings: createHttpBookingRepository(source.baseUrl),
    hostListings: createHttpHostListingRepository(source.baseUrl),
    listingViews: createHttpListingViewsRepository(source.baseUrl),
  };
}
