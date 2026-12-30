import type { Listing } from "@/lib/types";

// How a listing's stay works, in the words the listing page, the trip page and the host form use. Hours are whole hours
// of the day (0–23); an end before its start is the next day.

const SAFETY_DEVICES = ["Smoke alarm", "Carbon monoxide alarm", "Fire extinguisher", "First aid kit"] as const;
const ALARMS: readonly string[] = ["Smoke alarm", "Carbon monoxide alarm"];

/** 15 reads "3:00 PM"; 0 reads "12:00 AM". */
export function formatHour(hour: number): string {
  const twelveHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelveHour}:00 ${hour < 12 ? "AM" : "PM"}`;
}

/** When guests can arrive: a window, or from an hour with no limit. */
export function checkInText(listing: Pick<Listing, "checkInFrom" | "checkInUntil">): string {
  return listing.checkInUntil === null
    ? `Check-in after ${formatHour(listing.checkInFrom)}`
    : `Check-in: ${formatHour(listing.checkInFrom)} – ${formatHour(listing.checkInUntil)}`;
}

export function checkOutText(listing: Pick<Listing, "checkOutBy">): string {
  return `Checkout before ${formatHour(listing.checkOutBy)}`;
}

/** The house rules, arrival first. Pets and self check-in are amenities the host ticks. */
export function houseRules(listing: Listing): string[] {
  const { quietHoursFrom, quietHoursUntil } = listing;
  const rules = [
    checkInText(listing),
    checkOutText(listing),
    listing.amenities.includes("Self check-in") && "Self check-in",
    `${listing.maxGuests} guests maximum`,
    listing.amenities.includes("Pets allowed") ? "Pets allowed" : "No pets",
    quietHoursFrom !== null &&
      quietHoursUntil !== null &&
      `Quiet hours: ${formatHour(quietHoursFrom)} – ${formatHour(quietHoursUntil)}`,
    listing.eventsAllowed ? "Events allowed" : "No parties or events",
    listing.smokingAllowed ? "Smoking allowed" : "No smoking",
  ];
  return rules.filter((rule) => typeof rule === "string");
}

/** The safety devices a place has, and each alarm it doesn't report. */
export function safetyNotes(amenities: readonly string[]): string[] {
  return SAFETY_DEVICES.flatMap((device) => {
    if (amenities.includes(device)) return [device];
    return ALARMS.includes(device) ? [`${device} not reported`] : [];
  });
}
