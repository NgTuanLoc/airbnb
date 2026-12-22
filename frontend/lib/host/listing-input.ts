import type { Listing } from "@/lib/types";
import { HOST_CITIES } from "./options";
import type { HostListingInput } from "./schemas";

/** The form values for editing an existing host listing. */
export function toHostListingInput(listing: Listing): HostListingInput {
  return {
    title: listing.title,
    description: listing.description,
    propertyType: listing.propertyType,
    category: listing.category,
    cityId: listing.cityId ?? HOST_CITIES.find((c) => c.name === listing.location.city)?.id ?? "",
    maxGuests: listing.maxGuests,
    bedrooms: listing.bedrooms,
    beds: listing.beds,
    baths: listing.baths,
    amenities: [...listing.amenities],
    photos: [...listing.photos],
    pricePerNight: listing.pricePerNight,
  };
}
