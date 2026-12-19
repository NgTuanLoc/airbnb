import { withErrorEnvelope } from "@/lib/api-routes/request";
import { ok } from "@/lib/api-routes/envelope";
import { clientIp } from "@/lib/auth/client-ip";
import { getAuthGateway } from "@/lib/auth/gateway";
import { clearedSessionCookie, cookieValue } from "@/lib/auth/session";
import { logError } from "@/lib/observability/log";

export const POST = withErrorEnvelope(async (request: Request) => {
  const token = cookieValue(request);
  if (token) {
    try {
      await getAuthGateway().logout(token, { clientIp: clientIp(request) });
    } catch (error) {
      // The cookie is cleared regardless: a backend outage must not keep someone logged in here.
      logError("Revoking the session failed", error);
    }
  }
  return Response.json(ok(null), { headers: { "Set-Cookie": clearedSessionCookie() } });
});
