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

  test("falls back to the city name for listings without a cityId", () => {
    const built = buildHostListing("hl-a", "u-x", input, "listed");
    const listing = { ...built, cityId: undefined };
    expect(toHostListingInput(listing).cityId).toBe(input.cityId);
  });
});
