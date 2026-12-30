import { describe, expect, test } from "vitest";
import { buildHostListing } from "@/lib/test/fakes/mock-host-listing-repository";
import { hostListingInputSchema } from "./schemas";
import { validInput } from "./test-fixtures";
import { toHostListingInput } from "./listing-input";

const input = hostListingInputSchema.parse(validInput);

describe("toHostListingInput", () => {
  test("prefills the city from the stored cityId even if the city name changed", () => {
    const listing = { ...buildHostListing("hl-a", "u-x", input, "listed"), location: { ...buildHostListing("hl-a", "u-x", input, "listed").location, city: "Renamed" } };
    expect(toHostListingInput(listing).cityId).toBe(input.cityId);
  });

  test("prefills everything the host gave, how the stay works and the private fields included", () => {
    const given = { ...input, checkInUntil: 21, quietHoursFrom: 22, quietHoursUntil: 7, minNights: 3, weeklyDiscount: 10, monthlyDiscount: 20 };
    expect(toHostListingInput(buildHostListing("hl-a", "u-x", given, "listed"))).toEqual(given);
  });

  test("a listing saved before rooms prefills no room for each photo", () => {
    const listing = { ...buildHostListing("hl-a", "u-x", input, "listed"), photoRooms: [] };
    expect(toHostListingInput(listing).photoRooms).toEqual(["", ""]);
  });

  test("a listing read without its private fields prefills them empty", () => {
    const listing = { ...buildHostListing("hl-a", "u-x", input, "listed"), address: undefined, checkInInstructions: undefined };
    expect(toHostListingInput(listing)).toMatchObject({ address: "", checkInInstructions: "" });
  });

  test("falls back to the city name for listings without a cityId", () => {
    const built = buildHostListing("hl-a", "u-x", input, "listed");
    const listing = { ...built, cityId: undefined };
    expect(toHostListingInput(listing).cityId).toBe(input.cityId);
  });
});
