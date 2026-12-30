import { z } from "zod";
import { AMENITY_OPTIONS, HOST_CATEGORIES, HOST_CITIES, MAX_PHOTOS, PROPERTY_TYPES, ROOM_OPTIONS } from "./options";
import { UPLOADED_PHOTO_PATTERN } from "./uploaded-photos";

const oneOf = (values: readonly string[], message: string) => z.string().refine((value) => values.includes(value), message);
const unique = (values: string[]) => new Set(values).size === values.length;
const TITLE = "Titles need 5–80 characters";
const DESCRIPTION = "Descriptions need 20–1000 characters";
const PHOTOS = `Pick 1 to ${MAX_PHOTOS} photos`;
const ROOMS = "Pick a listed room for each photo";
const PRICE = "Price must be between $10 and $10,000";
const ADDRESS = "Addresses need 5–200 characters";
const DISCOUNT = "Discounts are whole percents from 0 to 50";
const MIN_NIGHTS = "Minimum stays are 1 to 30 nights";
// A whole hour of the day; an end before its start is the next day.
const hour = z.number().int("Pick an hour").min(0, "Pick an hour").max(23, "Pick an hour");
const discount = z.number().int(DISCOUNT).min(0, DISCOUNT).max(50, DISCOUNT);

/** A host's listing as the form and the API take it: shared, so both validate the same way. */
export const hostListingInputSchema = z.object({
  title: z.string().trim().min(5, TITLE).max(80, TITLE),
  description: z.string().trim().min(20, DESCRIPTION).max(1000, DESCRIPTION),
  propertyType: oneOf(PROPERTY_TYPES, "Pick a property type"),
  category: oneOf(HOST_CATEGORIES, "Pick a category"),
  cityId: oneOf(HOST_CITIES.map((city) => city.id), "Pick a city"),
  maxGuests: z.number().int().min(1).max(16),
  bedrooms: z.number().int().min(0).max(20),
  beds: z.number().int().min(1).max(30),
  baths: z.number().min(0.5).max(20).refine((value) => Number.isInteger(value * 2), "Baths go in steps of 0.5"),
  amenities: z.array(oneOf(AMENITY_OPTIONS, "Unknown amenity")).refine(unique, "Amenities must be unique"),
  // A gallery photo (any on its host, so a listing keeps one the gallery dropped) or an uploaded one, as the API takes
  // them; the actions also check uploads are processed and the host's own.
  photos: z.array(z.string().refine((value) => value.startsWith("https://images.unsplash.com/") || UPLOADED_PHOTO_PATTERN.test(value), PHOTOS)).min(1, PHOTOS).max(MAX_PHOTOS, PHOTOS).refine(unique, PHOTOS),
  // Beside photos: the room each one shows, "" for none.
  photoRooms: z.array(z.string().refine((room) => room === "" || (ROOM_OPTIONS as readonly string[]).includes(room), ROOMS)),
  pricePerNight: z.number().int(PRICE).min(10, PRICE).max(10000, PRICE),
  // Only the host and guests with a confirmed booking see the address and the check-in instructions.
  address: z.string().trim().min(5, ADDRESS).max(200, ADDRESS),
  neighborhood: z.string().trim().max(500, "Neighborhood descriptions need at most 500 characters"),
  checkInFrom: hour,
  // None: no limit.
  checkInUntil: hour.nullable(),
  checkOutBy: hour,
  smokingAllowed: z.boolean(),
  eventsAllowed: z.boolean(),
  quietHoursFrom: hour.nullable(),
  quietHoursUntil: hour.nullable(),
  checkInInstructions: z.string().trim().max(1000, "Check-in instructions need at most 1000 characters"),
  minNights: z.number().int(MIN_NIGHTS).min(1, MIN_NIGHTS).max(30, MIN_NIGHTS),
  // Weekly: stays of 7 to 27 nights; monthly: 28 or more.
  weeklyDiscount: discount,
  monthlyDiscount: discount,
}).refine((input) => input.photoRooms.length === input.photos.length, {
  message: ROOMS,
  path: ["photoRooms"],
}).refine((input) => (input.quietHoursFrom === null) === (input.quietHoursUntil === null), {
  message: "Quiet hours need a start and an end",
  path: ["quietHoursUntil"],
});

export type HostListingInput = z.infer<typeof hostListingInputSchema>;

export const listingStatusSchema = z.object({ status: z.enum(["listed", "unlisted"]) });
