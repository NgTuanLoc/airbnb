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
    // A listing saved before rooms has none for its photos.
    photoRooms: listing.photos.map((_, i) => listing.photoRooms[i] ?? ""),
    pricePerNight: listing.pricePerNight,
    checkInFrom: listing.checkInFrom,
    checkInUntil: listing.checkInUntil,
    checkOutBy: listing.checkOutBy,
    smokingAllowed: listing.smokingAllowed,
    eventsAllowed: listing.eventsAllowed,
    quietHoursFrom: listing.quietHoursFrom,
    quietHoursUntil: listing.quietHoursUntil,
    minNights: listing.minNights,
    weeklyDiscount: listing.weeklyDiscount,
    monthlyDiscount: listing.monthlyDiscount,
    neighborhood: listing.neighborhood,
    // The host's own endpoint includes them; the public listing leaves them out.
    address: listing.address ?? "",
    checkInInstructions: listing.checkInInstructions ?? "",
  };
}
