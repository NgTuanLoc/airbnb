import { describe, expect, test } from "vitest";
import { listings, LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";
import { checkInText, formatHour, houseRules, safetyNotes } from "./stay-rules";

const listing = { ...listings[0], ...LISTING_DEFAULTS, maxGuests: 4, amenities: ["Wifi"] };

describe("formatHour", () => {
  test.each([
    [0, "12:00 AM"],
    [7, "7:00 AM"],
    [12, "12:00 PM"],
    [15, "3:00 PM"],
    [23, "11:00 PM"],
  ])("%i is %s", (hour, text) => {
    expect(formatHour(hour)).toBe(text);
  });
});

describe("checkInText", () => {
  test("an arrival window, or no limit", () => {
    expect(checkInText({ checkInFrom: 15, checkInUntil: 20 })).toBe("Check-in: 3:00 PM – 8:00 PM");
    expect(checkInText({ checkInFrom: 16, checkInUntil: null })).toBe("Check-in after 4:00 PM");
  });
});

describe("houseRules", () => {
  test("a listing that allows nothing special", () => {
    expect(houseRules(listing)).toEqual([
      "Check-in after 3:00 PM",
      "Checkout before 11:00 AM",
      "4 guests maximum",
      "No pets",
      "No parties or events",
      "No smoking",
    ]);
  });

  test("a listing that says everything, pets and self check-in from its amenities", () => {
    const relaxed = {
      ...listing,
      amenities: ["Self check-in", "Pets allowed"],
      checkInUntil: 20,
      checkOutBy: 10,
      quietHoursFrom: 22,
      quietHoursUntil: 7,
      eventsAllowed: true,
      smokingAllowed: true,
    };

    expect(houseRules(relaxed)).toEqual([
      "Check-in: 3:00 PM – 8:00 PM",
      "Checkout before 10:00 AM",
      "Self check-in",
      "4 guests maximum",
      "Pets allowed",
      "Quiet hours: 10:00 PM – 7:00 AM",
      "Events allowed",
      "Smoking allowed",
    ]);
  });
});

describe("safetyNotes", () => {
  test("a place that reports no alarms says so", () => {
    expect(safetyNotes(["Wifi"])).toEqual(["Smoke alarm not reported", "Carbon monoxide alarm not reported"]);
  });

  test("a place lists the safety devices it has, in a fixed order", () => {
    const amenities = ["First aid kit", "Wifi", "Fire extinguisher", "Carbon monoxide alarm", "Smoke alarm"];
    expect(safetyNotes(amenities)).toEqual([
      "Smoke alarm",
      "Carbon monoxide alarm",
      "Fire extinguisher",
      "First aid kit",
    ]);
  });
});
