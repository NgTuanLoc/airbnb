import { jsonError, withErrorEnvelope } from "@/lib/api-routes/request";
import { relayToApi } from "@/lib/api-routes/relay";
import { apiBaseUrl } from "@/lib/api-base-url";
import { LISTING_ID_PATTERN } from "@/lib/insights/views";

/** Records one view of a listing (the beacon on listing pages). */
export const POST = withErrorEnvelope(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  // Also keeps "." and ".." from resolving to another backend path.
  if (!LISTING_ID_PATTERN.test(id)) return jsonError("Listing not found", 404);
  return relayToApi(apiBaseUrl(), `/api/listings/${id}/views`, request, { method: "POST", session: false });
});
