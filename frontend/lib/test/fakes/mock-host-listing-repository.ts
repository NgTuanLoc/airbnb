import { HOST_CITIES, HOST_LISTING_ID_PREFIX } from "@/lib/host/options";
import type { HostListingInput } from "@/lib/host/schemas";
import type { Listing } from "@/lib/types";
import type { HostListingRepository } from "@/lib/repositories/host-listing-repository";

const MAX_OFFSET_STEPS = 2000; // ±0.02° in 0.00001° steps

/** A stable offset in [-0.02, 0.02]° from the listing id, so host listings in one city don't share a map pin. */
export function coordinateOffset(id: string, salt: string): number {
  let hash = 0;
  for (const ch of salt + id) {
    hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) | 0; // NOSONAR: | 0 wraps to 32 bits, as Java's String.hashCode does; it isn't a truncation
  }
  return ((Math.abs(hash) % (2 * MAX_OFFSET_STEPS + 1)) - MAX_OFFSET_STEPS) / 100000;
}

/** The Listing a host's input describes: new host listings have no rating or reviews yet. */
export function buildHostListing(id: string, hostId: string, input: HostListingInput, status: "listed" | "unlisted"): Listing {
  const city = HOST_CITIES.find((c) => c.id === input.cityId);
  if (!city) throw new Error(`Unknown city '${input.cityId}'`);
  return {
    id,
    title: input.title,
    location: { city: city.name, country: city.country, lat: city.lat + coordinateOffset(id, "lat"), lng: city.lng + coordinateOffset(id, "lng") },
    cityId: city.id,
    photos: [...input.photos],
    photoRooms: [...input.photoRooms],
    pricePerNight: input.pricePerNight,
    rating: 0,
    reviewCount: 0,
    isGuestFavorite: false,
    hostId,
    category: input.category,
    description: input.description,
    propertyType: input.propertyType,
    maxGuests: input.maxGuests,
    bedrooms: input.bedrooms,
    beds: input.beds,
    baths: input.baths,
    amenities: [...input.amenities],
    checkInFrom: input.checkInFrom,
    checkInUntil: input.checkInUntil,
    checkOutBy: input.checkOutBy,
    smokingAllowed: input.smokingAllowed,
    eventsAllowed: input.eventsAllowed,
    quietHoursFrom: input.quietHoursFrom,
    quietHoursUntil: input.quietHoursUntil,
    minNights: input.minNights,
    weeklyDiscount: input.weeklyDiscount,
    monthlyDiscount: input.monthlyDiscount,
    neighborhood: input.neighborhood,
    address: input.address,
    checkInInstructions: input.checkInInstructions,
    status,
  };
}

// In memory, by listing id.
const store = new Map<string, Listing>();

function owned(hostId: string, id: string): Listing | null {
  const listing = store.get(id);
  return listing?.hostId === hostId ? listing : null;
}

export interface MockHostListingRepository extends HostListingRepository {
  /** Every listed host listing, for the fake catalog (the API's search has them). */
  listPublic(): Promise<Listing[]>;
}

export const mockHostListingRepository: MockHostListingRepository = {
  listForHost(hostId) {
    return Promise.resolve([...store.values()].filter((l) => l.hostId === hostId).reverse());
  },

  findById(id) {
    return Promise.resolve(store.get(id) ?? null);
  },

  create(hostId, input) {
    const listing = buildHostListing(`${HOST_LISTING_ID_PREFIX}${crypto.randomUUID()}`, hostId, input, "listed");
    store.set(listing.id, listing);
    return Promise.resolve(listing);
  },

  update(hostId, id, input) {
    const current = owned(hostId, id);
    if (!current) return Promise.resolve(null);
    const updated = buildHostListing(id, hostId, input, current.status ?? "listed");
    store.set(id, updated);
    return Promise.resolve(updated);
  },

  setStatus(hostId, id, status) {
    const current = owned(hostId, id);
    if (!current) return Promise.resolve(null);
    const updated: Listing = { ...current, status };
    store.set(id, updated);
    return Promise.resolve(updated);
  },

  listPublic() {
    return Promise.resolve([...store.values()].filter((l) => l.status !== "unlisted"));
  },
};
