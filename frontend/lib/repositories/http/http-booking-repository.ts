import { z } from "zod";
import { bookingSchema, quoteSchema, staySchema } from "@/lib/api-client/schemas";
import { PAYMENT_ERRORS, type PaymentError } from "@/lib/bookings/payment";
import type { BookingRepository, Refused } from "../booking-repository";
import { apiCall, expectData, type ApiResult } from "./api-call";

// The backend charges through the payment service (3 attempts of up to 4 s each) before it answers.
const BOOKING_TIMEOUT_MS = 20_000;

const isPaymentError = (code: string | undefined): code is PaymentError => code !== undefined && Object.hasOwn(PAYMENT_ERRORS, code);

/** The API's 404 (no such listing) or 400 (a booking rule), with its message; null for any other answer. */
function refusal(result: ApiResult<unknown>): Refused | null {
  if ((result.status === 404 || result.status === 400) && result.error) return { refused: { status: result.status, error: result.error } };
  return null;
}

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
      // The API checks the listing and prices the stay; this only passes the guest's request on.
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
      // 402 is a decline and a 400 with invalid_card is the card; any other 400 is a booking rule, in the API's words.
      if ((result.status === 402 || result.status === 400) && isPaymentError(result.code)) return { paymentError: result.code };
      // 201 confirmed, or 202 still pending while the payment settles.
      return refusal(result) ?? expectData(result, "POST", "/api/bookings");
    },
    async quote(stay) {
      const guests = String(stay.guests.adults + stay.guests.children);
      const path = `/api/listings/${encodeURIComponent(stay.listingId)}/quote?${new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests })}`;
      const result = await apiCall(baseUrl, "GET", path, quoteSchema, { auth: false });
      return refusal(result) ?? expectData(result, "GET", path);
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
