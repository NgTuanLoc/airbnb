import { headers } from "next/headers";

/**
 * The browser's IP from the incoming request, to forward to the backend's rate limiter. It is the LAST
 * x-forwarded-for entry: the first is client-controlled and spoofable, the last is appended by the nearest proxy.
 * Deployment assumption: the last entry is only trustworthy when a proxy in front of Next appends x-forwarded-for.
 * Exposed directly, a client could pick its own rate-limit bucket.
 */
export function clientIpFromHeader(value: string | null): string | undefined {
  return value?.split(",").at(-1)?.trim() || undefined;
}

export function clientIp(request: Request): string | undefined {
  return clientIpFromHeader(request.headers.get("x-forwarded-for"));
}

/**
 * The visitor's IP as a header for a call to the API, from a page or a route handler: without it, the API's rate limiter
 * sees every visitor as this server and they share one budget.
 */
export async function forwardedFor(): Promise<Record<string, string>> {
  const ip = await visitorIp();
  return ip ? { "x-forwarded-for": ip } : {};
}

/** The visitor's IP in a page or a Server Action. */
export async function visitorIp(): Promise<string | undefined> {
  return clientIpFromHeader((await headers()).get("x-forwarded-for"));
}
