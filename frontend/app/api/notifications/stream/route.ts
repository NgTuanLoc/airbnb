import { connection } from "next/server";
import { withErrorEnvelope } from "@/lib/api-routes/request";
import { traceHeaders } from "@/lib/api-routes/trace";
import { logError } from "@/lib/observability/log";

// no-transform keeps the response out of compression, which would hold events back until a buffer filled.
const EVENT_STREAM_HEADERS = { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform" };
// An error status would make EventSource give up for good: while the service is unreachable it's told to retry later.
const RETRY_LATER = "retry: 15000\n\n";

/**
 * The live announcements (Server-Sent Events), relayed from the notification service so the browser stays on this
 * origin. The browser's Last-Event-ID goes along, so a page that reconnects gets the broadcasts it missed. No timeout:
 * the stream stays open until the browser leaves (its abort closes the service's stream too).
 */
export const GET = withErrorEnvelope(async (request: Request) => {
  // Its setting exists only on the server that runs: without this the build would prerender the 204 below.
  await connection();
  const baseUrl = process.env.NOTIFICATIONS_HTTP;
  // 204 tells EventSource not to reconnect: without NOTIFICATIONS_HTTP there's no notification service.
  if (!baseUrl) return new Response(null, { status: 204 });

  const headers = new Headers({ accept: "text/event-stream", ...traceHeaders() });
  const lastEventId = request.headers.get("last-event-id");
  if (lastEventId) headers.set("last-event-id", lastEventId);
  try {
    const upstream = await fetch(new URL("/events", baseUrl), {
      headers,
      cache: "no-store",
      signal: request.signal,
    });
    if (upstream.ok && upstream.body) return new Response(upstream.body, { headers: EVENT_STREAM_HEADERS });
    logError(`The notification service's event stream answered ${upstream.status}`);
  } catch (error) {
    if (!request.signal.aborted) logError("Couldn't reach the notification service's event stream", error);
  }
  return new Response(RETRY_LATER, { headers: EVENT_STREAM_HEADERS });
});
