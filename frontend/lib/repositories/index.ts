import "server-only";
import { apiBaseUrl } from "../api-base-url";
import type { BookingRepository } from "./booking-repository";
import type { HostListingRepository } from "./host-listing-repository";
import { createHttpBookingRepository } from "./http/http-booking-repository";
import { createHttpHostListingRepository } from "./http/http-host-listing-repository";
import { createHttpListingViewsRepository } from "./http/http-listing-views-repository";
import { createHttpRepositories, type Repositories } from "./http/http-repositories";
import { createHttpWishlistRepository } from "./http/http-wishlist-repository";
import type { ListingViewsRepository } from "./listing-views-repository";
import type { WishlistRepository } from "./wishlist-repository";

export type { Repositories };

export interface AppRepositories extends Repositories {
  wishlists: WishlistRepository;
  bookings: BookingRepository;
  hostListings: HostListingRepository;
  listingViews: ListingViewsRepository;
}

/** The API's data (API_HTTP). Unit tests get in-memory fakes instead (lib/test/fakes, installed by vitest.setup.ts). */
export function getRepositories(): AppRepositories {
  const baseUrl = apiBaseUrl();
  return {
    ...createHttpRepositories(baseUrl),
    wishlists: createHttpWishlistRepository(baseUrl),
    bookings: createHttpBookingRepository(baseUrl),
    hostListings: createHttpHostListingRepository(baseUrl),
    listingViews: createHttpListingViewsRepository(baseUrl),
  };
}
