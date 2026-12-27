import { vi } from "vitest";

type Answer = (url: URL, init?: RequestInit) => Response | Promise<Response>;

// fetch, answered by path: a function answers with its Response, anything else is sent as JSON with a 200. A path with
// no answer is a 404. `calls` keeps every URL asked for.
export function stubApi(routes: Record<string, unknown>) {
  const calls: URL[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
    calls.push(url);
    const route = routes[url.pathname];
    if (route === undefined) return new Response(null, { status: 404 });
    return typeof route === "function" ? (route as Answer)(url, init) : Response.json(route);
  });
  return { calls };
}

// The console's session: 401 until POST /api/session answers `signInStatus` 204, then the session; DELETE ends it.
export function sessionRoute(signInStatus = 204, signedIn = false): Answer {
  return (_url, init) => {
    if (init?.method === "POST") {
      signedIn = signInStatus === 204;
      return new Response(null, { status: signInStatus });
    }
    if (init?.method === "DELETE") {
      signedIn = false;
      return new Response(null, { status: 204 });
    }
    return signedIn ? Response.json({ siteUrl: "http://site.test" }) : new Response(null, { status: 401 });
  };
}
