import type { Quote } from "@/lib/types";
import { callApi } from "./request";
import { quoteSchema } from "./schemas";

/** The API's quote for a stay (through Next's relay): whether it's free and what it costs. */
export function fetchQuote(listingId: string, stay: { checkIn: string; checkOut: string; guests: number }): Promise<Quote> {
  const query = new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stay.guests) });
  return callApi(`/api/listings/${encodeURIComponent(listingId)}/quote?${query}`, quoteSchema);
}
