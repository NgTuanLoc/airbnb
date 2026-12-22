import { apiBaseUrl } from "@/lib/api-base-url";
import { relayToApi } from "@/lib/api-routes/relay";
import { withErrorEnvelope } from "@/lib/api-routes/request";

/** Whether a stay is free and what it would cost: the API's quote, by the rules its bookings use. Public. */
export const GET = withErrorEnvelope(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { search } = new URL(request.url);
  return relayToApi(apiBaseUrl(), `/api/listings/${encodeURIComponent(id)}/quote${search}`, request, { session: false });
});
