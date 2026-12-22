import type { Route } from "next";

const BASE = "https://x.invalid";

/**
 * A post-login target: same-site paths only, so ?next= can't send anyone to another site.
 * Resolved the way a browser would (it strips tabs and newlines, treats "\" as "/"), then the origin is compared.
 */
export function safeNextPath(next: string | null | undefined): Route {
  if (!next?.startsWith("/")) return "/";
  try {
    const url = new URL(next, BASE);
    // Dot segments can normalize to "//host", which a browser reads as protocol-relative.
    if (url.origin !== BASE || url.pathname.startsWith("//")) return "/";
    return (url.pathname + url.search + url.hash) as Route;
  } catch {
    return "/";
  }
}

/** The login page, coming back to `next` afterwards. */
export function loginPath(next: string): Route {
  return `/login?next=${encodeURIComponent(next)}`;
}

/** A page that comes back to `next` afterwards; plain when `next` is the homepage. */
export function pathWithNext(path: Route, next: string): Route {
  return next === "/" ? path : (`${path}?next=${encodeURIComponent(next)}` as Route);
}
