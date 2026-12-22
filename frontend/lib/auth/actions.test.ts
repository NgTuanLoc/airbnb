// @vitest-environment node
import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { disconnectProvider, logIn, logOut, register, startOAuth } from "./actions";

const gateway = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn(), logout: vi.fn(), startExternal: vi.fn(), disconnect: vi.fn() }));
vi.mock("@/lib/auth/gateway", () => ({ getAuthGateway: () => gateway }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

// The browser's cookies as an action sees them, and what it sets.
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Record<string, unknown> }>());
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options?: Record<string, unknown>) => void jar.set(name, { value, options }),
  }),
}));

const user = { id: "usr_1", name: "Ana", email: "ana@example.com" };
const okSession = { ok: true, session: { user, token: "tok_abc", expiresAt: "2031-01-08T00:00:00Z" } };
const ip = { clientIp: "203.0.113.7" };
const sessionCookie = { path: "/", httpOnly: true, sameSite: "lax", maxAge: 604800, secure: false };
const credentials = { email: "ana@example.com", password: "pw-12345" };
const newAccount = { name: "Ana", ...credentials, confirmPassword: "pw-12345" };
const flowInJar = () => JSON.parse(Buffer.from(jar.get("oauth_flow")!.value, "base64url").toString());

beforeEach(() => {
  jar.clear();
  Object.values(gateway).forEach((fn) => fn.mockReset());
  vi.mocked(refresh).mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe("logIn", () => {
  test("keeps the gateway's token in the httpOnly session cookie and answers the user", async () => {
    gateway.login.mockResolvedValueOnce(okSession);

    expect(await logIn(credentials)).toEqual({ ok: true, data: user });
    expect(gateway.login).toHaveBeenCalledWith(credentials, ip);
    expect(jar.get("session")).toEqual({ value: "tok_abc", options: sessionCookie });
  });

  test("revokes the session the browser already had, and a revoke failure never fails the login", async () => {
    gateway.login.mockResolvedValue(okSession);
    gateway.logout.mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    jar.set("session", { value: "tok_old" });

    expect(await logIn(credentials)).toEqual({ ok: true, data: user });
    expect(gateway.logout).toHaveBeenCalledWith("tok_old", ip);

    gateway.logout.mockClear();
    await logIn(credentials);
    expect(gateway.logout).not.toHaveBeenCalled();
  });

  test("a refusal is the gateway's message, and sets no cookie", async () => {
    gateway.login.mockResolvedValueOnce({ ok: false, status: 401, error: "Email or password is incorrect" });

    expect(await logIn(credentials)).toEqual({ ok: false, error: "Email or password is incorrect" });
    expect(jar.has("session")).toBe(false);
  });

  test("checks what it's sent before the gateway", async () => {
    expect(await logIn({ email: "nope", password: "pw-12345" })).toEqual({ ok: false, error: "Enter a valid email address" });
    expect(gateway.login).not.toHaveBeenCalled();
  });

  test("an API outage is a message to retry", async () => {
    gateway.login.mockRejectedValueOnce(new Error("fetch failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await logIn(credentials)).toEqual({ ok: false, error: "Something went wrong. Try again." });
  });
});

describe("register", () => {
  test("sends name, email and password only, and starts the session in place of the old one", async () => {
    gateway.register.mockResolvedValueOnce(okSession);
    jar.set("session", { value: "tok_old" });

    expect(await register(newAccount)).toEqual({ ok: true, data: user });
    expect(gateway.register).toHaveBeenCalledWith({ name: "Ana", ...credentials }, ip);
    expect(gateway.logout).toHaveBeenCalledWith("tok_old", ip);
    expect(jar.get("session")?.value).toBe("tok_abc");
  });

  test("refuses mismatched passwords before the gateway", async () => {
    expect(await register({ ...newAccount, confirmPassword: "pw-99999" })).toEqual({ ok: false, error: "Passwords do not match" });
    expect(gateway.register).not.toHaveBeenCalled();
  });
});

describe("logOut", () => {
  test("revokes the cookie's token and clears the cookie", async () => {
    jar.set("session", { value: "tok_abc" });
    gateway.logout.mockResolvedValueOnce(undefined);

    await logOut();

    expect(gateway.logout).toHaveBeenCalledWith("tok_abc", ip);
    expect(jar.get("session")).toEqual({ value: "", options: { ...sessionCookie, maxAge: 0 } });
  });

  test("still clears the cookie when the API is down", async () => {
    jar.set("session", { value: "tok_abc" });
    gateway.logout.mockRejectedValueOnce(new Error("fetch failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await logOut();

    expect(jar.get("session")?.options?.maxAge).toBe(0);
  });
});

describe("startOAuth", () => {
  const started = { ok: true, authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=s", flowId: "flow_abc", provider: "google" };

  test("answers the provider's address and keeps the flow id and a safe next path in the flow cookie", async () => {
    gateway.startExternal.mockResolvedValueOnce(started);

    expect(await startOAuth({ provider: "google", next: "//evil.com" })).toEqual({ ok: true, data: started.authorizationUrl });
    expect(gateway.startExternal).toHaveBeenCalledWith({ provider: "google", email: undefined, link: false }, { ...ip, token: undefined });
    expect(jar.get("oauth_flow")?.options).toEqual({ path: "/api/auth", httpOnly: true, sameSite: "lax", maxAge: 600, secure: false });
    expect(flowInJar()).toEqual({ id: "flow_abc", next: "/", intent: "login" });
  });

  test("a connect flow needs a session, sends its token, and comes back to Login & security", async () => {
    expect(await startOAuth({ provider: "google", link: true })).toEqual({ ok: false, error: "Log in to continue" });
    expect(gateway.startExternal).not.toHaveBeenCalled();

    jar.set("session", { value: "tok_abc" });
    gateway.startExternal.mockResolvedValueOnce(started);
    await startOAuth({ provider: "google", link: true, next: "/trips" });

    expect(gateway.startExternal).toHaveBeenCalledWith({ provider: "google", email: undefined, link: true }, { ...ip, token: "tok_abc" });
    expect(flowInJar()).toEqual({ id: "flow_abc", next: "/account/security", intent: "link" });
  });

  test("a refusal is the gateway's message, and sets no cookie", async () => {
    gateway.startExternal.mockResolvedValueOnce({ ok: false, status: 404, error: "Single sign-on isn't set up for that email's domain.", code: "sso_not_configured" });

    expect(await startOAuth({ provider: "sso", email: "alex@acme.example" })).toEqual({ ok: false, error: "Single sign-on isn't set up for that email's domain." });
    expect(jar.has("oauth_flow")).toBe(false);
  });

  test("an invalid email is refused before the gateway", async () => {
    expect(await startOAuth({ provider: "sso", email: "nope" })).toEqual({ ok: false, error: "Enter a valid email address" });
    expect(gateway.startExternal).not.toHaveBeenCalled();
  });
});

describe("disconnectProvider", () => {
  test("needs a session", async () => {
    expect(await disconnectProvider("google")).toEqual({ ok: false, error: "Log in to continue" });
    expect(gateway.disconnect).not.toHaveBeenCalled();
  });

  test("refuses a provider key no provider has, before the gateway (it goes into the API's path)", async () => {
    jar.set("session", { value: "tok_abc" });
    expect(await disconnectProvider("..")).toEqual({ ok: false, error: "That sign-in option isn't connected" });
    expect(gateway.disconnect).not.toHaveBeenCalled();
  });

  test("disconnects through the gateway and refreshes the page, or answers its refusal", async () => {
    jar.set("session", { value: "tok_abc" });
    gateway.disconnect.mockResolvedValueOnce(null).mockResolvedValueOnce({ ok: false, status: 409, error: "Connect another sign-in method first.", code: "last_login_method" });

    expect(await disconnectProvider("google")).toEqual({ ok: true, data: null });
    expect(gateway.disconnect).toHaveBeenCalledWith("tok_abc", "google", ip);
    expect(refresh).toHaveBeenCalledOnce();
    expect(await disconnectProvider("google")).toEqual({ ok: false, error: "Connect another sign-in method first." });
  });
});
