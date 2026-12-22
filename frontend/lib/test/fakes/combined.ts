import { HOST_LISTING_ID_PREFIX } from "@/lib/host/options";
import { matchesFilters } from "@/lib/test/fakes/match-listing";
import type { HostRepository } from "@/lib/repositories/host-repository";
import type { ListingRepository } from "@/lib/repositories/listing-repository";
import type { MockHostListingRepository } from "./mock-host-listing-repository";
import type { HostProfileRepository } from "./mock-host-profile-repository";

/** The fake public catalog: fixture listings, then listed host listings that pass the same filters. */
export function combineListings(catalog: ListingRepository, hostListings: MockHostListingRepository): ListingRepository {
  return {
    async findAll(filters) {
      const [fromCatalog, fromHosts] = await Promise.all([catalog.findAll(filters), hostListings.listPublic()]);
      return [...fromCatalog, ...fromHosts.filter((listing) => matchesFilters(listing, filters))];
    },
    findById: (id) => (id.startsWith(HOST_LISTING_ID_PREFIX) ? hostListings.findById(id) : catalog.findById(id)),
  };
}

/** Hosts: a host profile (account ids are opaque) wins; everyone else comes from the catalog. */
export function combineHosts(catalog: HostRepository, profiles: HostProfileRepository): HostRepository {
  return { findById: async (id) => (await profiles.findById(id)) ?? catalog.findById(id) };
}
