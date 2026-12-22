import type { CardInput, PaymentError } from "@/lib/bookings/payment";
import type { Booking, Quote, Stay } from "@/lib/types";

export interface GuestRef { id: string; name: string; email: string }
/** The stay a guest asks for; the API checks the listing and prices it. */
export type NewBooking = Pick<Booking, "listingId" | "checkIn" | "checkOut" | "guests">;
/** The API's no, in its words: an unknown listing (404), or a rule the stay breaks (400), such as booking your own place. */
export interface Refused { refused: { status: 400 | 404; error: string } }

export interface BookingRepository {
  listForUser(userId: string): Promise<Booking[]>;
  /** Visible to the booking's guest and host. */
  findById(userId: string, id: string): Promise<Booking | null>;
  /**
   * Books and pays: a confirmed booking, or a pending one while the payment settles. "unavailable" when a pending or
   * confirmed stay of the listing shares a night (half-open [checkIn, checkOut)); paymentError when the card was refused.
   */
  create(guest: GuestRef, booking: NewBooking, card?: CardInput): Promise<Booking | "unavailable" | { paymentError: PaymentError } | Refused>;
  /** Whether the stay is free and what it would cost, by the rules bookings use. Public. */
  quote(stay: NewBooking): Promise<Quote | Refused>;
  /** Guest only; "started" once check-in day has come. */
  cancel(userId: string, id: string): Promise<Booking | "not-found" | "started">;
  listForHost(hostId: string): Promise<Booking[]>;
  /** Pending or confirmed stays that end after today, by check-in. */
  availability(listingId: string): Promise<Stay[]>;
}
