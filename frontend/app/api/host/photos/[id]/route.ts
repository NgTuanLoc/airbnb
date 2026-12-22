import { jsonError, unauthorized, withErrorEnvelope } from "@/lib/api-routes/request";
import { sessionFromRequest } from "@/lib/auth/session";
import { apiBaseUrl } from "@/lib/api-base-url";
import { relayToApi } from "@/lib/api-routes/relay";
import { uploadedPhotoId, uploadedPhotoUrl } from "@/lib/host/uploaded-photos";

/** An uploaded photo's processing status, for its uploader only (the backend checks ownership). */
export const GET = withErrorEnvelope(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!(await sessionFromRequest(request))) return unauthorized();
  const id = uploadedPhotoId(uploadedPhotoUrl((await params).id));
  if (!id) return jsonError("Photo not found", 404);
  return relayToApi(apiBaseUrl(), `/api/photos/${id}`, request);
});
