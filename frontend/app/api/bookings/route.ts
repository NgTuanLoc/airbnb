import { ok } from "@/lib/api-routes/envelope";
import { jsonError, parseBody, unauthorized, withErrorEnvelope } from "@/lib/api-routes/request";
import { sessionFromRequest } from "@/lib/auth/session";
import { PAYMENT_ERRORS, type PaymentError } from "@/lib/bookings/payment";
import { bookingRequestSchema } from "@/lib/bookings/schemas";
import { getRepositories } from "@/lib/repositories";

/** Books and pays for the signed-in guest. The API checks the listing, prices the stay (never from the client) and charges the card. */
export const POST = withErrorEnvelope(async (request: Request) => {
  const user = await sessionFromRequest(request);
  if (!user) return unauthorized();
  const body = await parseBody(request, bookingRequestSchema);
  if ("error" in body) return body.error;

  const { listingId, checkIn, checkOut, adults, children, card } = body.data;
  if (!card) return paymentError("invalid_card");
  const booking = await getRepositories().bookings.create(
    { id: user.id, name: user.name, email: user.email },
    { listingId, checkIn, checkOut, guests: { adults, children } },
    card,
  );
  if (booking === "unavailable") return jsonError("Those dates were just booked. Pick different dates.", 409);
  if ("paymentError" in booking) return paymentError(booking.paymentError);
  if ("refused" in booking) return jsonError(booking.refused.error, booking.refused.status);
  // 202: the payment hasn't settled yet; the trip page shows it as processing.
  return Response.json(ok(booking), { status: booking.status === "pending" ? 202 : 201 });
});

function paymentError(code: PaymentError): Response {
  const { message, status } = PAYMENT_ERRORS[code];
  return jsonError(message, status, code);
}
