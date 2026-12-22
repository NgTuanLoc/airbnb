// @vitest-environment node
import { describe, expect, test } from "vitest";
import { GET } from "./route";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { sessionCookieHeader } from "@/lib/auth/test-helpers";
import { getRepositories } from "@/lib/repositories";

const url = "http://localhost/api/wishlists";

describe("GET /api/wishlists", () => {
  test("needs a session, and a garbage session cookie is none", async () => {
    const res = await GET(new Request(url));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ success: false, error: "Log in to continue", traceId: expect.any(String) });
    expect((await GET(new Request(url, { headers: { cookie: `${SESSION_COOKIE}=garbage` } }))).status).toBe(401);
  });

  test("lists the signed-in user's wishlists, newest first", async () => {
    const email = `guest-${crypto.randomUUID()}@example.com`;
    await getRepositories().wishlists.create(`u-${email}`, "Summer");
    await getRepositories().wishlists.create(`u-${email}`, "Cabins");

    const all = await (await GET(new Request(url, { headers: { cookie: sessionCookieHeader(email) } }))).json();

    expect(all.data.map((w: { name: string }) => w.name)).toEqual(["Cabins", "Summer"]);
  });
});
