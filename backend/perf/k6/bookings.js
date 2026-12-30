// Bookings test: the write path end to end (API, payments, the payment provider, the outbox and what reads it). Bookers
// quote a stay and book it with the provider's test cards: approved, declined, short of funds, approved after the
// provider fails twice (the payment service retries) and still processing (settled later by webhook). Every booking
// they get is read back and cancelled, and every stay is 10 to 20 years ahead, so no one's dates are ever taken.
// Meanwhile racers send ten identical requests at once for the same nights: the database lets exactly one through,
// and double_bookings counts the races where more got in.
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";
import { API, between, call, catalog, nightsFor, params, perTag, pick, requireEnv, signIn, stay } from "./lib/api.js";
import { summary, TREND_STATS } from "./report.js";

// The payment provider's test cards (Airbnb.PaymentProvider/Charges.cs), how often bookers use each and its answer.
const CARDS = [
  { outcome: "approved", number: "4242424242424242", weight: 50, status: 201 },
  { outcome: "declined", number: "4000000000000002", weight: 10, status: 402 },
  { outcome: "short of funds", number: "4000000000009995", weight: 10, status: 402 },
  { outcome: "retried", number: "4000000000000119", weight: 15, status: 201 },
  { outcome: "processing", number: "4000000000000077", weight: 15, status: 202 },
];
const RACERS = 10;
const RACE = "POST /bookings (race)";
const doubleBookings = new Counter("double_bookings");

export const options = {
  summaryTrendStats: TREND_STATS,
  batchPerHost: RACERS, // a race's requests all at once (k6 sends 6 per host at a time by default)
  scenarios: {
    bookers: { executor: "constant-vus", vus: 5, duration: "1m", exec: "book" },
    racers: { executor: "constant-vus", vus: 2, duration: "1m", exec: "race" },
  },
  thresholds: {
    double_bookings: ["count==0"],
    ...perTag("name", ["GET /listings/{id}/quote", "GET /bookings/{id}"], 500),
    ...perTag(
      "name",
      [...CARDS.map(({ outcome }) => `POST /bookings (${outcome})`), RACE, "POST /bookings/{id}/cancel"],
      2000,
    ),
  },
};

export function setup() {
  requireEnv();
  return { listings: catalog().listings, token: signIn("k6-booker@perf.test", "k6 Booker").token };
}

const card = (number) => ({ number, expMonth: 12, expYear: new Date().getFullYear() + 5, cvc: "123" });

function pickCard() {
  let roll = Math.random() * 100; // NOSONAR: picks a test card, not a secret
  for (const card of CARDS) {
    roll -= card.weight;
    if (roll < 0) return card;
  }
  return CARDS[0];
}

function request(listing) {
  return {
    listingId: listing.id,
    ...stay(3650, 7300, nightsFor(listing, 7)),
    adults: between(1, Math.min(listing.maxGuests, 4)),
    children: 0,
  };
}

const cancel = (id, token) => call("POST", "POST /bookings/{id}/cancel", `/api/bookings/${id}/cancel`, { token });

export function book({ listings, token }) {
  const listing = pick(listings);
  const stayRequest = request(listing);
  const { checkIn, checkOut, adults } = stayRequest;
  call(
    "GET",
    "GET /listings/{id}/quote",
    `/api/listings/${listing.id}/quote?checkIn=${checkIn}&checkOut=${checkOut}&guests=${adults}`,
  );
  const { outcome, number, status } = pickCard();
  const res = call("POST", `POST /bookings (${outcome})`, "/api/bookings", {
    body: { ...stayRequest, card: card(number) },
    token,
    expect: status,
  });
  // Declined bookings keep no nights and can't be cancelled (409 payment_declined).
  if (res.status === 201 || res.status === 202) {
    const id = res.json("data.id");
    call("GET", "GET /bookings/{id}", `/api/bookings/${id}`, { token });
    cancel(id, token);
  }
  sleep(1);
}

export function race({ listings, token }) {
  const body = JSON.stringify({ ...request(pick(listings)), card: card(CARDS[0].number) });
  const racer = ["POST", `${API}/api/bookings`, body, params(RACE, token, [201, 202, 409])];
  const responses = http.batch(Array.from({ length: RACERS }, () => racer));
  const winners = responses.filter((r) => r.status === 201 || r.status === 202);
  doubleBookings.add(Math.max(0, winners.length - 1));
  check(responses, {
    "a race has one winner": () => winners.length === 1,
    "a race's losers get 409": (all) => all.every((r) => winners.includes(r) || r.status === 409),
  });
  for (const winner of winners) cancel(winner.json("data.id"), token);
  sleep(1);
}

export const handleSummary = summary("bookings", "Bookings test");
