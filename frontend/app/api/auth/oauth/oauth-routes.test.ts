// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET as callback } from "../callback/[provider]/route";
import { OAUTH_FLOW_COOKIE, encodeFlow, type OAuthFlow } from "@/lib/auth/oauth-flow";

const gateway = vi.hoisted(() => ({ completeExternal: vi.fn(), logout: vi.fn() }));
vi.mock("@/lib/auth/gateway", () => ({ getAuthGateway: () => gateway }));

const user = { id: "usr_1", name: "Ana", email: "ana@example.com" };
const session = { user, token: "tok_new", expiresAt: "2031-01-08T00:00:00Z" };

const setCookies = (response: Response) => response.headers.getSetCookie();
const params = (provider: string) => ({ params: Promise.resolve({ provider }) });

function callbackRequest(query: string, flow?: OAuthFlow, extraCookie?: string) {
  const cookies = [flow && `${OAUTH_FLOW_COOKIE}=${encodeFlow(flow)}`, extraCookie].filter(Boolean).join("; ");
  return new Request(`http://localhost/api/auth/callback/google?${query}`, { headers: cookies ? { cookie: cookies } : {} });
}

beforeEach(() => Object.values(gateway).forEach((fn) => fn.mockReset()));
afterEach(() => vi.restoreAllMocks());

describe("GET /api/auth/callback/[provider]", () => {
  const login = { id: "flow_abc", next: "/trips", intent: "login" as const };

  test("a sign-in sets the session, clears the flow, revokes the old session and goes to next", async () => {
    gateway.completeExternal.mockResolvedValueOnce({ ok: true, session });
    gateway.logout.mockResolvedValueOnce(undefined);

    const response = await callback(callbackRequest("code=c1&state=s1&iss=https%3A%2F%2Faccounts.google.com", login, "session=tok_old"), params("google"));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/trips");
    expect(gateway.completeExternal).toHaveBeenCalledWith(
      { provider: "google", flowId: "flow_abc", state: "s1", code: "c1", iss: "https://accounts.google.com" },
      { clientIp: undefined },
    );
    const cookies = setCookies(response);
    expect(cookies[0]).toMatch(/^oauth_flow=; .*Max-Age=0/);
    expect(cookies[1]).toMatch(/^session=tok_new; Path=\/; HttpOnly; SameSite=Lax; Max-Age=604800$/);
    expect(gateway.logout).toHaveBeenCalledWith("tok_old", { clientIp: undefined });
  });

  test("without the flow cookie nothing is redeemed", async () => {
    const response = await callback(callbackRequest("code=c1&state=s1"), params("google"));

    expect(response.headers.get("location")).toBe("/login?error=expired&provider=google");
    expect(gateway.completeExternal).not.toHaveBeenCalled();
  });

  test("a provider error (the person cancelled) lands on the log-in page, keeping next", async () => {
    const response = await callback(callbackRequest("error=access_denied&state=s1", login), params("google"));

    expect(response.headers.get("location")).toBe("/login?error=cancelled&provider=google&next=%2Ftrips");
    expect(setCookies(response)).toEqual([expect.stringMatching(/^oauth_flow=; .*Max-Age=0/)]);
  });

  test("a refusal becomes its code; anything else, or a gateway crash, is a plain failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    gateway.completeExternal
      .mockResolvedValueOnce({ ok: false, status: 409, error: "An account with this email already exists.", code: "account_exists" })
      .mockResolvedValueOnce({ ok: false, status: 400, error: "That sign-in attempt doesn't match.", code: "flow_mismatch" })
      .mockRejectedValueOnce(new Error("POST /api/auth/external/callback failed with 502"));
    const flow = { ...login, next: "/" };

    for (const expected of ["account_exists", "failed", "failed"]) {
      const response = await callback(callbackRequest("code=c1&state=s1", flow), params("google"));
      expect(response.headers.get("location")).toBe(`/login?error=${expected}&provider=google`);
    }
  });

  test("a connect flow returns to Login & security, with what was connected or why not", async () => {
    gateway.completeExternal
      .mockResolvedValueOnce({ ok: true, linked: { provider: "github", email: "ana@example.com" } })
      .mockResolvedValueOnce({ ok: false, status: 409, error: "That account is already connected to another user.", code: "identity_in_use" });
    const link = { id: "flow_abc", next: "/account/security", intent: "link" as const };

    const connected = await callback(callbackRequest("code=c1&state=s1", link), params("github"));
    const refused = await callback(callbackRequest("code=c1&state=s1", link), params("github"));

    expect(connected.headers.get("location")).toBe("/account/security?connected=github");
    expect(setCookies(connected).some((c) => c.startsWith("session="))).toBe(false);
    expect(refused.headers.get("location")).toBe("/account/security?error=identity_in_use&provider=github");
  });

  test("a callback without a code is a failure", async () => {
    const response = await callback(callbackRequest("state=s1", login), params("google"));
    expect(response.headers.get("location")).toBe("/login?error=failed&provider=google&next=%2Ftrips");
  });
});
