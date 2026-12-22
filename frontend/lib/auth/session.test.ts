// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";
import { encodeSession, userFromCredentials } from "@/lib/test/fakes/mock-session";
import { SESSION_COOKIE, sessionCookie, sessionCookieOptions, sessionFromRequest } from "./session";

describe("session cookie", () => {
  const user = userFromCredentials("ana@example.com", "Ana");

  afterEach(() => vi.unstubAllEnvs());

  test("is an httpOnly lax cookie for 7 days, as a header and as a Server Action sets it", () => {
    expect(sessionCookie(encodeSession(user))).toBe(`${SESSION_COOKIE}=${encodeSession(user)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
    expect(sessionCookieOptions()).toEqual({ path: "/", httpOnly: true, sameSite: "lax", maxAge: 604800, secure: false });
  });

  test("is Secure in production only", () => {
    expect(sessionCookie("tok")).not.toContain("Secure");
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookie("tok")).toMatch(/; Max-Age=604800; Secure$/);
    expect(sessionCookieOptions().secure).toBe(true);
  });

  test("reads the session from a request's cookie header among other cookies", async () => {
    const request = new Request("http://localhost/", { headers: { cookie: `theme=dark; ${SESSION_COOKIE}=${encodeSession(user)}; x=1` } });
    expect(await sessionFromRequest(request)).toEqual(user);
    expect(await sessionFromRequest(new Request("http://localhost/"))).toBeNull();
  });
});
