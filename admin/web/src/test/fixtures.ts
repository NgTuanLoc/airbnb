import accounts from "./fixtures/accounts.json";
import bookings from "./fixtures/bookings.json";
import daily from "./fixtures/daily.json";
import entries from "./fixtures/entries.json";
import income from "./fixtures/income.json";
import listings from "./fixtures/listings.json";
import stays from "./fixtures/stays.json";

// What the services answer in tests, as they send it: a Sunday's activity up to noon and the days before (entries,
// newest first); the accounts, rooms and bookings it names (the API's envelopes); and the income report for the 30 days
// to that Sunday and the 30 before (UTC, daily), with the audit trail's daily counts for those 60 days; and Ocean View
// Loft's stay over that Sunday. NOW is when the tests run.
export const NOW = new Date("2026-12-27T12:00:00Z");

export { accounts, bookings, daily, entries, income, listings, stays };

// A room just listed: no photos, reviews or description yet.
export const freshRoom = {
  ...listings.data[0],
  id: "l3",
  title: "Garden studio",
  photos: [],
  reviewCount: 0,
  rating: 0,
  description: "",
};
