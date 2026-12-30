// What people do on the site, one visit per k6 iteration. Each journey takes setup()'s data (catalog() plus
// memberData()) and a pause after the visit, in seconds: a person's time on the page, left out by tests that set the
// pace themselves (breakpoint.js).
import { sleep } from "k6";
import { between, call, chance, nightsFor, pick, signIn, stay } from "./api.js";

// Every request name the journeys use: the report's rows (perTag("name", ENDPOINTS, ...)).
export const ENDPOINTS = [
  "GET /listings",
  "GET /listings?filters",
  "GET /listings/{id}",
  "POST /listings/{id}/views",
  "GET /listings/{id}/views",
  "GET /hosts/{id}",
  "GET /reviews",
  "GET /bookings/availability",
  "GET /listings/{id}/quote",
  "GET /cities",
  "GET /experiences",
  "GET /experiences/{id}",
  "GET /services",
  "GET /services/{id}",
  "GET /auth/me",
  "GET /bookings/mine",
  "GET /bookings/hosting",
  "GET /wishlists",
  "POST /wishlists/{id}/listings",
  "GET /wishlists/{id}",
];

const WISHLIST = "k6 saves";

// The member journeys' session and wishlist, from setup(): one k6 user (k6@perf.test) for every member VU, and one
// list it saves to, found by name, so runs reuse it and it never holds more than the 60 seeded homes.
export function memberData() {
  const { token } = signIn("k6@perf.test", "k6 Load Test");
  const lists = call("GET", "GET /wishlists", "/api/wishlists", { token }).json("data") ?? [];
  const existing = lists.find((list) => list.name === WISHLIST);
  const wishlistId =
    existing?.id ??
    call("POST", "POST /wishlists", "/api/wishlists", {
      body: { name: WISHLIST, listingId: null },
      token,
      expect: 201,
    }).json("data.id");
  return { token, wishlistId };
}

function search({ cities, categories }) {
  const filters = [`location=${encodeURIComponent(pick(cities))}`, `guests=${between(1, 4)}`];
  if (chance(0.5)) filters.push(`category=${encodeURIComponent(pick(categories))}`);
  if (chance(0.3)) filters.push("minPrice=100", "maxPrice=400");
  return filters.join("&");
}

// Someone looking for a place: the home page (now and then a second page), a filtered search, then one home's page
// with everything it loads, a price for some dates included.
export function guest(data, pause = 1) {
  const listing = pick(data.listings);
  call("GET", "GET /listings", `/api/listings?page=${chance(0.3) ? 2 : 1}`);
  call("GET", "GET /listings?filters", `/api/listings?${search(data)}`);
  call("GET", "GET /listings/{id}", `/api/listings/${listing.id}`);
  // One view per listing page, as the browser records it: through Kafka into the counts.
  call("POST", "POST /listings/{id}/views", `/api/listings/${listing.id}/views`, { expect: 202 });
  call("GET", "GET /listings/{id}/views", `/api/listings/${listing.id}/views`);
  call("GET", "GET /hosts/{id}", `/api/hosts/${listing.hostId}`);
  call("GET", "GET /reviews", `/api/reviews?subjectId=${listing.id}`);
  call("GET", "GET /bookings/availability", `/api/bookings/availability?listingId=${listing.id}`);
  const { checkIn, checkOut } = stay(7, 180, nightsFor(listing, 6));
  const guests = between(1, listing.maxGuests);
  call(
    "GET",
    "GET /listings/{id}/quote",
    `/api/listings/${listing.id}/quote?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`,
  );
  call("GET", "GET /cities", "/api/cities");
  sleep(pause);
}

// Someone browsing experiences and services, sometimes by category, and opening one of each.
export function explorer(data, pause = 1) {
  const experience = pick(data.experiences);
  const byCategory = (categories) => (chance(0.5) ? `?category=${encodeURIComponent(pick(categories))}` : "");
  call("GET", "GET /experiences", `/api/experiences${byCategory(data.experienceCategories)}`);
  call("GET", "GET /experiences/{id}", `/api/experiences/${experience}`);
  call("GET", "GET /reviews", `/api/reviews?subjectId=${experience}`);
  call("GET", "GET /services", `/api/services${byCategory(data.serviceCategories)}`);
  call("GET", "GET /services/{id}", `/api/services/${pick(data.services)}`);
  sleep(pause);
}

// A signed-in member: their account, trips and hosting, and saving a home to a wishlist. Members share one list, so
// only the statuses are checked: a save loads, changes and saves the list, and two at once can lose one (by design,
// MyWishlists.Handler).
export function member(data, pause = 1) {
  const token = data.token;
  call("GET", "GET /auth/me", "/api/auth/me", { token });
  call("GET", "GET /bookings/mine", "/api/bookings/mine", { token });
  call("GET", "GET /bookings/hosting", "/api/bookings/hosting", { token });
  call("GET", "GET /wishlists", "/api/wishlists", { token });
  const listingId = pick(data.listings).id;
  call("POST", "POST /wishlists/{id}/listings", `/api/wishlists/${data.wishlistId}/listings`, {
    body: { listingId },
    token,
  });
  call("GET", "GET /wishlists/{id}", `/api/wishlists/${data.wishlistId}`, { token });
  sleep(pause);
}

// The site's traffic, one visit at a time: mostly guests, some explorers, a few members.
export function visitor(data, pause = 1) {
  const roll = Math.random(); // NOSONAR: picks a journey, not a secret
  if (roll < 0.7) guest(data, pause);
  else if (roll < 0.9) explorer(data, pause);
  else member(data, pause);
}
