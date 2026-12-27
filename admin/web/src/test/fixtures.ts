import accounts from "./fixtures/accounts.json";
import bookings from "./fixtures/bookings.json";
import entries from "./fixtures/entries.json";
import listings from "./fixtures/listings.json";

// What the services answer in tests, as they send it: a Sunday's activity up to noon and the days before (entries,
// newest first), and the accounts, rooms and bookings it names (the API's envelopes). NOW is when the tests run.
export const NOW = new Date("2026-12-27T12:00:00Z");

export { accounts, bookings, entries, listings };
