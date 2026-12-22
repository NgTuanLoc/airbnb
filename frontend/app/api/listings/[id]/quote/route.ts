import { ok } from "@/lib/api-routes/envelope";
import { relayToApi } from "@/lib/api-routes/relay";
import { jsonError, withErrorEnvelope } from "@/lib/api-routes/request";
import { bookingRefusal, bookingRequestSchema, nightsBetweenDates } from "@/lib/bookings/schemas";
import { dataSource } from "@/lib/data-source";
import { getRepositories } from "@/lib/repositories";
import { calculatePriceBreakdown } from "@/lib/reservation/pricing";

/**
 * Whether a stay is free and what it would cost, by the booking rules (dates, bookingRefusal, price math), so a quote
 * never disagrees with a booking. Public. In api mode the API's quote answers, with the rules its bookings use.
 */
export const GET = withErrorEnvelope(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const url = new URL(request.url);
  const source = dataSource();
  if (source.kind === "api") {
    return relayToApi(source.baseUrl, `/api/listings/${encodeURIComponent(id)}/quote${url.search}`, request, { session: false });
  }
  const query = url.searchParams;
  const parsed = bookingRequestSchema.safeParse({
    listingId: id,
    checkIn: query.get("checkIn") ?? "",
    checkOut: query.get("checkOut") ?? "",
    adults: query.get("guests") ?? "",
    children: 0,
  });
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);

  const repos = getRepositories();
  const listing = await repos.listings.findById(id);
  if (!listing) return jsonError(`Listing '${id}' was not found`, 404);
  const { checkIn, checkOut, adults: guests } = parsed.data;
  const refusal = bookingRefusal(listing, guests);
  if (refusal) return jsonError(refusal, 400);

  // Nights are half-open [checkIn, checkOut): a check-out day can be the next guest's check-in day.
  const stays = await repos.bookings.availability(id);
  const available = !stays.some((stay) => stay.checkIn < checkOut && checkIn < stay.checkOut);
  const nights = nightsBetweenDates(checkIn, checkOut);
  return Response.json(ok({ listingId: id, title: listing.title, checkIn, checkOut, nights, available, priceBreakdown: calculatePriceBreakdown(listing.pricePerNight, nights) }));
});
