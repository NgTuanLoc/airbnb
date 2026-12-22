import { afterEach, expect, test, vi } from "vitest";
import type { Quote } from "@/lib/types";
import { fetchQuote } from "./quote";

const quote: Quote = {
  listingId: "hl-1",
  title: "Cabin",
  checkIn: "2027-03-01",
  checkOut: "2027-03-03",
  nights: 2,
  available: true,
  priceBreakdown: { lineItems: [{ label: "$100 x 2 nights", amount: 200 }], total: 303 },
};

afterEach(() => vi.unstubAllGlobals());

test("fetchQuote asks for the stay's quote and returns it", async () => {
  const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, data: quote }) } as Response);
  vi.stubGlobal("fetch", f);

  await expect(fetchQuote("hl-1", { checkIn: "2027-03-01", checkOut: "2027-03-03", guests: 3 })).resolves.toEqual(quote);
  expect(f.mock.calls[0][0]).toBe("/api/listings/hl-1/quote?checkIn=2027-03-01&checkOut=2027-03-03&guests=3");
});
