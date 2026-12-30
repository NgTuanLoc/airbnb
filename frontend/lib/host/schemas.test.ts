import { describe, expect, test } from "vitest";
import { hostListingInputSchema, listingStatusSchema } from "./schemas";
import { AMENITY_OPTIONS, HOST_CITIES, PHOTO_OPTIONS } from "./options";
import { validInput } from "./test-fixtures";

const UPLOADED = "0192f3a4b5c6d7e8f9a0b1c2d3e4f5a6";

// Distinct gallery-host photos, as many as asked.
const gallery = (count: number) => Array.from({ length: count }, (_, i) => `https://images.unsplash.com/photo-${i + 1}?w=1200&q=80`);

function firstError(override: Record<string, unknown>): string | undefined {
  const parsed = hostListingInputSchema.safeParse({ ...validInput, ...override });
  return parsed.success ? undefined : parsed.error.issues[0]?.message;
}

describe("hostListingInputSchema", () => {
  test("accepts a valid listing and trims the text", () => {
    const parsed = hostListingInputSchema.parse(validInput);
    expect(parsed.title).toBe("Sunny cabin by the lake");
    expect(parsed).toMatchObject({
      address: "Castle Creek Road, Aspen",
      neighborhood: "Ten minutes from downtown Aspen, with trailheads up the road.",
      checkInInstructions: "The lockbox code arrives the day before.",
    });
  });

  test("takes how the stay works: hours, rules, a minimum stay and discounts", () => {
    const rules = {
      checkInFrom: 16, checkInUntil: 22, checkOutBy: 10, smokingAllowed: true, eventsAllowed: true,
      quietHoursFrom: 22, quietHoursUntil: 7, minNights: 3, weeklyDiscount: 10, monthlyDiscount: 25,
    };
    expect(hostListingInputSchema.parse({ ...validInput, ...rules })).toMatchObject(rules);
  });

  test("the neighborhood and the check-in instructions may be left empty", () => {
    expect(firstError({ neighborhood: "", checkInInstructions: "" })).toBeUndefined();
  });

  test("takes uploaded photos next to gallery ones", () => {
    const photos = [`/api/photos/${UPLOADED}`, PHOTO_OPTIONS[0]];
    expect(hostListingInputSchema.parse({ ...validInput, photos, photoRooms: ["", ""] }).photos).toEqual(photos);
  });

  test("a listing keeps a photo the gallery no longer offers", () => {
    const photos = ["https://images.unsplash.com/photo-1475087542963-13ab5e611954?w=800&q=80"];
    expect(hostListingInputSchema.parse({ ...validInput, photos, photoRooms: [""] }).photos).toEqual(photos);
  });

  test("refuses a 21st photo", () => {
    const photos = gallery(21);
    expect(firstError({ photos, photoRooms: photos.map(() => "") })).toBe("Pick 1 to 20 photos");
  });

  test("takes up to 20 photos, each naming its room or none", () => {
    const photos = gallery(20);
    const photoRooms = photos.map((_, i) => ["Kitchen", "", "View", "Bedroom"][i % 4]);
    expect(hostListingInputSchema.parse({ ...validInput, photos, photoRooms })).toMatchObject({ photos, photoRooms });
  });

  test("offers twelve cities and twelve gallery photos", () => {
    expect(HOST_CITIES.map((c) => c.id)).toEqual([
      "wilmington", "athens", "aspen", "malibu", "kyoto", "lisbon", "rome", "paris", "ubud", "tulum", "queenstown", "cape-town",
    ]);
    expect(new Set(PHOTO_OPTIONS).size).toBe(12);
    expect(PHOTO_OPTIONS.every((url) => url.startsWith("https://images.unsplash.com/"))).toBe(true);
    expect(AMENITY_OPTIONS).toContain("Pool");
  });

  test.each([
    [{ title: "Hut" }, "Titles need 5–80 characters"],
    [{ title: "x".repeat(81) }, "Titles need 5–80 characters"],
    [{ description: "Too short" }, "Descriptions need 20–1000 characters"],
    [{ propertyType: "Castle" }, "Pick a property type"],
    [{ category: "All" }, "Pick a category"],
    [{ cityId: "atlantis" }, "Pick a city"],
    [{ photos: [] }, "Pick 1 to 20 photos"],
    [{ photos: ["https://evil.example.com/x.jpg"] }, "Pick 1 to 20 photos"],
    [{ photos: [PHOTO_OPTIONS[0], PHOTO_OPTIONS[0]] }, "Pick 1 to 20 photos"],
    [{ photos: ["/api/photos/../x"] }, "Pick 1 to 20 photos"],
    [{ photos: [`/api/photos/${UPLOADED}`, `/api/photos/${UPLOADED}`] }, "Pick 1 to 20 photos"],
    [{ photoRooms: ["Attic", ""] }, "Pick a listed room for each photo"],
    [{ photoRooms: ["Exterior"] }, "Pick a listed room for each photo"],
    [{ photoRooms: ["Exterior", "", ""] }, "Pick a listed room for each photo"],
    [{ amenities: ["Helipad"] }, "Unknown amenity"],
    [{ pricePerNight: 9 }, "Price must be between $10 and $10,000"],
    [{ pricePerNight: 10001 }, "Price must be between $10 and $10,000"],
    [{ pricePerNight: 99.5 }, "Price must be between $10 and $10,000"],
    [{ address: " Nope " }, "Addresses need 5–200 characters"],
    [{ address: "x".repeat(201) }, "Addresses need 5–200 characters"],
    [{ neighborhood: "x".repeat(501) }, "Neighborhood descriptions need at most 500 characters"],
    [{ checkInInstructions: "x".repeat(1001) }, "Check-in instructions need at most 1000 characters"],
    [{ quietHoursFrom: 22 }, "Quiet hours need a start and an end"],
    [{ quietHoursUntil: 7 }, "Quiet hours need a start and an end"],
    [{ minNights: 0 }, "Minimum stays are 1 to 30 nights"],
    [{ minNights: 31 }, "Minimum stays are 1 to 30 nights"],
    [{ weeklyDiscount: 51 }, "Discounts are whole percents from 0 to 50"],
    [{ monthlyDiscount: -1 }, "Discounts are whole percents from 0 to 50"],
    [{ weeklyDiscount: 7.5 }, "Discounts are whole percents from 0 to 50"],
  ])("rejects %o", (override, message) => {
    expect(firstError(override)).toBe(message);
  });

  test.each([
    { maxGuests: 0 }, { maxGuests: 17 }, { bedrooms: -1 }, { beds: 0 }, { baths: 0 }, { baths: 1.3 },
    { checkInFrom: 24 }, { checkInUntil: -1 }, { checkOutBy: 11.5 }, { quietHoursFrom: 25, quietHoursUntil: 7 },
  ])(
    "rejects an out-of-range number %o",
    (override) => {
      expect(firstError(override)).toBeDefined();
    },
  );

  test("the status body is listed or unlisted", () => {
    expect(listingStatusSchema.parse({ status: "unlisted" }).status).toBe("unlisted");
    expect(listingStatusSchema.safeParse({ status: "deleted" }).success).toBe(false);
  });
});
