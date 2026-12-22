import { z } from "zod";
import { bookingSchema, staySchema } from "@/lib/api-client/schemas";
import { PAYMENT_ERRORS, type PaymentError } from "@/lib/bookings/payment";
import type { BookingRepository } from "../booking-repository";
import { apiCall, expectData } from "./api-call";

// The backend charges through the payment service (3 attempts of up to 4 s each) before it answers.
const BOOKING_TIMEOUT_MS = 20_000;

const isPaymentError = (code: string | undefined): code is PaymentError => code !== undefined && Object.hasOwn(PAYMENT_ERRORS, code);

/** Bookings in the backend (spec §2): the session token from the cookie is the bearer. */
export function createHttpBookingRepository(baseUrl: string): BookingRepository {
  return {
    async listForUser() {
      return expectData(await apiCall(baseUrl, "GET", "/api/bookings/mine", z.array(bookingSchema)), "GET", "/api/bookings/mine");
    },
    async listForHost() {
      return expectData(await apiCall(baseUrl, "GET", "/api/bookings/hosting", z.array(bookingSchema)), "GET", "/api/bookings/hosting");
    },
    async findById(_userId, id) {
      const path = `/api/bookings/${encodeURIComponent(id)}`;
      const result = await apiCall(baseUrl, "GET", path, bookingSchema);
      return result.status === 404 ? null : expectData(result, "GET", path);
    },
    async create(_guest, booking, card) {
      // The API prices the stay from the listing, seed or host listing alike.
      const body = {
        listingId: booking.listingId,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        adults: booking.guests.adults,
        children: booking.guests.children,
        card,
      };
      const result = await apiCall(baseUrl, "POST", "/api/bookings", bookingSchema, { body, timeoutMs: BOOKING_TIMEOUT_MS });
      if (result.status === 409) return "unavailable";
      // 402 is a decline; a 400 with invalid_card is the card, any other 400 a bug and thrown below.
      if ((result.status === 402 || result.status === 400) && isPaymentError(result.code)) return { paymentError: result.code };
      // 201 confirmed, or 202 still pending while the payment settles.
      return expectData(result, "POST", "/api/bookings");
    },
    async cancel(_userId, id) {
      const path = `/api/bookings/${encodeURIComponent(id)}/cancel`;
      const result = await apiCall(baseUrl, "POST", path, bookingSchema, { timeoutMs: BOOKING_TIMEOUT_MS });
      if (result.status === 404) return "not-found";
      // Only trip_started (or an older backend without codes) means it began; other conflicts are errors.
      if (result.status === 409 && (result.code === undefined || result.code === "trip_started")) return "started";
      return expectData(result, "POST", path);
    },
    async availability(listingId) {
      const path = `/api/bookings/availability?listingId=${encodeURIComponent(listingId)}`;
      return expectData(await apiCall(baseUrl, "GET", path, z.array(staySchema), { auth: false }), "GET", path);
    },
  };
}
