import { jsonError, withErrorEnvelope } from "@/lib/api-routes/request";
import { apiBaseUrl } from "@/lib/api-base-url";
import { relayToApi } from "@/lib/api-routes/relay";
import { uploadedPhotoId, uploadedPhotoUrl } from "@/lib/host/uploaded-photos";

/** A processed host photo, public like the listing that shows it; the backend's cache headers pass through. */
export const GET = withErrorEnvelope(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = uploadedPhotoId(uploadedPhotoUrl((await params).id));
  if (!id) return jsonError("Photo not found", 404);
  return relayToApi(apiBaseUrl(), `/api/photos/${id}/image`, request, { session: false });
});
