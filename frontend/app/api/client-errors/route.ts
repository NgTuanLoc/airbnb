import { jsonError, parseBody, withErrorEnvelope } from "@/lib/api-routes/request";
import { clientErrorSchema } from "@/lib/observability/client-error";
import { logError } from "@/lib/observability/log";

const MAX_BYTES = 32 * 1024;
const PER_MINUTE = 60;
const MINUTE_MS = 60_000;

// ponytail: one counter for every visitor of this server; count per IP if one noisy browser ever hides the others.
let minute = { start: 0, count: 0 };

function overLimit(): boolean {
  const now = Date.now();
  minute = now - minute.start >= MINUTE_MS ? { start: now, count: 1 } : { ...minute, count: minute.count + 1 };
  return minute.count > PER_MINUTE;
}

/** Errors in visitors' browsers (lib/observability/report-error.ts), put in the server's log. Open to anyone, so bounded. */
export const POST = withErrorEnvelope(async (request: Request) => {
  if (Number(request.headers.get("content-length") ?? Infinity) > MAX_BYTES) return jsonError("Report too large", 413);
  if (overLimit()) return jsonError("Too many reports", 429);
  const parsed = await parseBody(request, clientErrorSchema);
  if ("error" in parsed) return parsed.error;

  const { path, message, stack } = parsed.data;
  logError(`Browser error on ${path}`, { message, stack });
  return new Response(null, { status: 204 });
});
