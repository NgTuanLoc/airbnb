import { ok } from "@/lib/api-routes/envelope";
import { jsonError, parseBody, unauthorized, withErrorEnvelope } from "@/lib/api-routes/request";
import { cookieValue, sessionFromRequest } from "@/lib/auth/session";
import { hostListingInputSchema } from "@/lib/host/schemas";
import { checkUploadedPhotos } from "@/lib/host/photo-status";
import { getRepositories } from "@/lib/repositories";

export const PUT = withErrorEnvelope(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await sessionFromRequest(request);
  if (!user) return unauthorized();
  const body = await parseBody(request, hostListingInputSchema);
  if ("error" in body) return body.error;
  const photoProblem = await checkUploadedPhotos(body.data.photos, cookieValue(request) ?? null);
  if (photoProblem) return jsonError(photoProblem, 400);

  const { id } = await params;
  const listing = await getRepositories().hostListings.update(user.id, id, body.data);
  return listing ? Response.json(ok(listing)) : jsonError("Listing not found", 404);
});
