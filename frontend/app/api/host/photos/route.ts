import { unauthorized, withErrorEnvelope } from "@/lib/api-routes/request";
import { sessionFromRequest } from "@/lib/auth/session";
import { apiBaseUrl } from "@/lib/api-base-url";
import { relayToApi } from "@/lib/api-routes/relay";

// A 10 MB photo on a slow connection needs longer than the usual backend timeout.
const UPLOAD_TIMEOUT_MS = 30_000;

/** Uploads one photo (multipart field `file`) to the backend's Media module. */
export const POST = withErrorEnvelope(async (request: Request) => {
  if (!(await sessionFromRequest(request))) return unauthorized();
  return relayToApi(apiBaseUrl(), "/api/photos", request, { method: "POST", timeoutMs: UPLOAD_TIMEOUT_MS });
});
