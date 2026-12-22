"use server";

import { refresh } from "next/cache";
import { act, invalid, isSafeId, LOGGED_OUT, type ActionResult } from "@/lib/action-result";
import { getSession } from "@/lib/auth/get-session";
import { getRepositories } from "@/lib/repositories";
import type { Booking } from "@/lib/types";
import { PAYMENT_ERRORS } from "./payment";
import { bookingRequestSchema, type BookingRequest } from "./schemas";

/**
 * Books and pays for the signed-in guest. The API checks the listing, prices the stay (never from the client) and
 * charges the card; a pending trip is one whose payment hasn't settled yet (its page shows it as processing).
 */
export async function book(request: BookingRequest): Promise<ActionResult<Pick<Booking, "id" | "status">>> {
  return act("Booking a stay", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const parsed = bookingRequestSchema.safeParse(request);
    if (!parsed.success) return invalid(parsed.error);
    const { listingId, checkIn, checkOut, adults, children, card } = parsed.data;
    if (!card) return { ok: false, error: PAYMENT_ERRORS.invalid_card };

    const booking = await getRepositories().bookings.create(
      { id: user.id, name: user.name, email: user.email },
      { listingId, checkIn, checkOut, guests: { adults, children } },
      card,
    );
    if (booking === "unavailable") return { ok: false, error: "Those dates were just booked. Pick different dates." };
    if ("paymentError" in booking) return { ok: false, error: PAYMENT_ERRORS[booking.paymentError] };
    if ("refused" in booking) return { ok: false, error: booking.refused.error };
    return { ok: true, data: { id: booking.id, status: booking.status } };
  });
}

/** Cancels the signed-in guest's trip and refreshes the page; answers its listing, whose calendar just changed. */
export async function cancelBooking(id: string): Promise<ActionResult<Pick<Booking, "listingId">>> {
  return act("Cancelling a trip", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const result = isSafeId(id) ? await getRepositories().bookings.cancel(user.id, id) : "not-found";
    if (result === "not-found") return { ok: false, error: "Booking not found" };
    if (result === "started") return { ok: false, error: "This trip has already started" };
    refresh();
    return { ok: true, data: { listingId: result.listingId } };
  });
}
