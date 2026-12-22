// @vitest-environment node
import { describe, expect, test } from "vitest";
import { GET as session } from "./session/route";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { sessionCookieHeader } from "@/lib/auth/test-helpers";

describe("GET /api/auth/session", () => {
  test("returns the logged-in user", async () => {
    const res = await session(new Request("http://localhost/api/auth/session", { headers: { cookie: sessionCookieHeader("ana@example.com") } }));
    expect((await res.json()).data.id).toBe("u-ana@example.com");
  });

  test("returns null when logged out or the cookie is garbage", async () => {
    expect((await (await session(new Request("http://localhost/api/auth/session"))).json()).data).toBeNull();
    const garbage = new Request("http://localhost/api/auth/session", { headers: { cookie: `${SESSION_COOKIE}=%%%` } });
    expect((await (await session(garbage)).json()).data).toBeNull();
  });
});
