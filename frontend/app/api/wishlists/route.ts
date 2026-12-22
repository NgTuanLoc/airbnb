import { ok } from "@/lib/api-routes/envelope";
import { unauthorized, withErrorEnvelope } from "@/lib/api-routes/request";
import { sessionFromRequest } from "@/lib/auth/session";
import { getRepositories } from "@/lib/repositories";

/** The signed-in user's wishlists, for the hearts (changes go through lib/wishlists/actions.ts). */
export const GET = withErrorEnvelope(async (request: Request) => {
  const user = await sessionFromRequest(request);
  if (!user) return unauthorized();
  return Response.json(ok(await getRepositories().wishlists.listForUser(user.id)));
});
