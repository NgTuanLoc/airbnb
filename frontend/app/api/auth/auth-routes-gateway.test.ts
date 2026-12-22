// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET as session } from "./session/route";

const gateway = vi.hoisted(() => ({ me: vi.fn() }));
vi.mock("@/lib/auth/gateway", () => ({ getAuthGateway: () => gateway }));

const user = { id: "usr_1", name: "Ana", email: "ana@example.com" };

describe("GET /api/auth/session over the gateway", () => {
  beforeEach(() => Object.values(gateway).forEach((fn) => fn.mockReset()));
  afterEach(() => vi.restoreAllMocks());

  test("session reads the user through the gateway, and a backend outage reads as logged out", async () => {
    gateway.me.mockResolvedValueOnce(user).mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const request = () => new Request("http://localhost/api/auth/session", { headers: { cookie: "session=tok_abc", "x-forwarded-for": "203.0.113.7" } });
    expect(await (await session(request())).json()).toEqual({ success: true, data: user, traceId: expect.any(String) });
    expect(gateway.me).toHaveBeenCalledWith("tok_abc", { clientIp: "203.0.113.7" });
    expect(await (await session(request())).json()).toEqual({ success: true, data: null, traceId: expect.any(String) });
  });
});
