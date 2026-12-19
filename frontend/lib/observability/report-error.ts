import { CLIENT_ERRORS_PATH, MAX_MESSAGE, MAX_STACK, type ClientError } from "./client-error";

// A page stuck throwing (in a render loop, say) mustn't flood the server.
const MAX_REPORTS = 10;
const reported = new Set<string>();

/** Sends an error in the browser to the server's log, once, and never throws. */
export function reportError(error: unknown): void {
  // Thrown while rendering on the server, which logged it with this digest.
  if (typeof error === "object" && error !== null && "digest" in error) return;

  const message = (String(error) || "Unknown error").slice(0, MAX_MESSAGE);
  const stack = error instanceof Error ? error.stack?.slice(0, MAX_STACK) : undefined;
  const key = `${message}\n${stack}`;
  if (reported.has(key) || reported.size >= MAX_REPORTS) return;
  reported.add(key);

  const body: ClientError = { message, stack, path: window.location.pathname };
  fetch(CLIENT_ERRORS_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    // Still sent when the page is being left.
    keepalive: true,
  }).catch(() => {
    // Offline, or the server is down: there's nobody to tell.
  });
}
