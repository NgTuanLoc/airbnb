import { nightsBetweenDates } from "@/lib/bookings/schemas";
import type { Booking, Listing } from "@/lib/types";
import type { BookingRepository, NewBooking, Refused } from "@/lib/repositories/booking-repository";
import { combineListings } from "./combined";
import { mockHostListingRepository } from "./mock-host-listing-repository";
import { mockListingRepository } from "./mock-listing-repository";
import { cardOutcome } from "./mock-payment";
import { calculatePriceBreakdown } from "./pricing";

// In memory, per guest id.
const store = new Map<string, Booking[]>();

// Seed and host listings, as the API books them.
const listings = combineListings(mockListingRepository, mockHostListingRepository);

const bookingsOf = (userId: string): Booking[] => store.get(userId) ?? [];
const allBookings = (): Booking[] => [...store.values()].flat();
const today = (): string => new Date().toISOString().slice(0, 10);
const holdsNights = (b: Booking): boolean => b.status === "confirmed" || b.status === "pending";
const byCheckIn = (a: Booking, b: Booking): number => a.checkIn.localeCompare(b.checkIn);
const refused = (status: 400 | 404, error: string): Refused => ({ refused: { status, error } });

// Nights are half-open [checkIn, checkOut): one guest's check-out day can be the next guest's check-in day.
function overlaps(a: Pick<Booking, "checkIn" | "checkOut">, b: Pick<Booking, "checkIn" | "checkOut">): boolean {
  return a.checkIn < b.checkOut && b.checkIn < a.checkOut;
}

const isTaken = (stay: NewBooking): boolean =>
  allBookings().some((b) => holdsNights(b) && b.listingId === stay.listingId && overlaps(b, stay));

/** The listing, or the API's refusal: unknown, unlisted, or too small for the party. */
async function bookable(stay: NewBooking): Promise<Listing | Refused> {
  const listing = await listings.findById(stay.listingId);
  if (!listing) return refused(404, `Listing '${stay.listingId}' was not found`);
  if (listing.status === "unlisted") return refused(400, "This place isn't taking bookings right now");
  if (stay.guests.adults + stay.guests.children > listing.maxGuests) return refused(400, `This place allows at most ${listing.maxGuests} guests`);
  return listing;
}

const priced = (listing: Listing, stay: NewBooking) =>
  calculatePriceBreakdown(listing.pricePerNight, nightsBetweenDates(stay.checkIn, stay.checkOut));

export const mockBookingRepository: BookingRepository = {
  listForUser(userId) {
    return Promise.resolve(bookingsOf(userId));
  },

  findById(userId, id) {
    return Promise.resolve(allBookings().find((b) => b.id === id && (b.guestId === userId || b.hostId === userId)) ?? null);
  },

  // The API's checks, in its order. Without a card it pays (tests only; the route always sends one). The slow test card
  // stays pending: there's no reconciler here.
  async create(guest, booking, card) {
    const listing = await bookable(booking);
    if ("refused" in listing) return listing;
    if (listing.hostId === guest.id) return refused(400, "You can't book your own listing");
    if (isTaken(booking)) return "unavailable";
    const outcome = card ? cardOutcome(card, new Date()) : "succeeded";
    if (outcome !== "succeeded" && outcome !== "pending") return { paymentError: outcome };
    const created: Booking = {
      ...booking,
      hostId: listing.hostId,
      priceBreakdown: priced(listing, booking),
      id: crypto.randomUUID(),
      guestId: guest.id,
      guestName: guest.name,
      guestEmail: guest.email,
      status: outcome === "pending" ? "pending" : "confirmed",
      createdAt: new Date().toISOString(),
    };
    store.set(guest.id, [...bookingsOf(guest.id), created]);
    return created;
  },

  async quote(stay) {
    const listing = await bookable(stay);
    if ("refused" in listing) return listing;
    return {
      listingId: listing.id,
      title: listing.title,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      nights: nightsBetweenDates(stay.checkIn, stay.checkOut),
      available: !isTaken(stay),
      priceBreakdown: priced(listing, stay),
    };
  },

  cancel(userId, id) {
    const booking = bookingsOf(userId).find((b) => b.id === id);
    if (!booking) return Promise.resolve("not-found");
    if (booking.status === "cancelled") return Promise.resolve(booking);
    if (booking.checkIn <= today()) return Promise.resolve("started");
    const cancelled: Booking = { ...booking, status: "cancelled", cancelledAt: new Date().toISOString() };
    store.set(userId, bookingsOf(userId).map((b) => (b.id === id ? cancelled : b)));
    return Promise.resolve(cancelled);
  },

  listForHost(hostId) {
    return Promise.resolve(allBookings().filter((b) => b.hostId === hostId).sort(byCheckIn));
  },

  availability(listingId) {
    const taken = allBookings()
      .filter((b) => b.listingId === listingId && holdsNights(b) && b.checkOut > today())
      .sort(byCheckIn)
      .map(({ checkIn, checkOut }) => ({ checkIn, checkOut }));
    return Promise.resolve(taken);
  },
};
