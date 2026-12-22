import { afterEach, describe, expect, test, vi } from "vitest";
import { GET } from "./route";

function quote(id: string, query: Record<string, string | number>) {
  const search = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]));
  return GET(new Request(`http://localhost/api/listings/${id}/quote?${search}`), { params: Promise.resolve({ id }) });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/listings/[id]/quote", () => {
  test("the API quotes it, with the same rules as its bookings", async () => {
    vi.stubEnv("API_HTTP", "http://backend.test");
    const body = { success: false, error: "This place allows at most 2 guests" };
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(body), { status: 400, headers: { "content-type": "application/json" } }),
    );

    const res = await quote("hl-1", { checkIn: "2031-01-01", checkOut: "2031-01-03", guests: 3 });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(body);
    expect(String(fetchSpy.mock.calls[0][0])).toBe("http://backend.test/api/listings/hl-1/quote?checkIn=2031-01-01&checkOut=2031-01-03&guests=3");
  });
});
