import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const fetchAvailability = vi.fn();
vi.mock("@/lib/api-client/availability", () => ({ fetchAvailability: (id: string) => fetchAvailability(id) }));
const fetchQuote = vi.fn();
vi.mock("@/lib/api-client/quote", () => ({ fetchQuote: (...args: unknown[]) => fetchQuote(...args) }));

import { useReservationState } from "./use-reservation-state";

const L1 = { id: "l1", maxGuests: 4, minNights: 1 };

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useReservationState with booked nights", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2031, 0, 15));
    fetchAvailability.mockReset();
    fetchAvailability.mockResolvedValue([{ checkIn: "2031-02-10", checkOut: "2031-02-13" }]);
  });
  afterEach(() => vi.useRealTimers());

  async function ready() {
    const hook = renderHook(() => useReservationState(L1), { wrapper });
    await waitFor(() => expect(hook.result.current.blockedRanges).toHaveLength(1));
    return hook;
  }

  test("clear drops both dates", async () => {
    const { result } = await ready();
    act(() => result.current.select(new Date(2031, 1, 1)));
    act(() => result.current.select(new Date(2031, 1, 3)));

    act(() => result.current.clear());

    expect(result.current.checkIn).toBeNull();
    expect(result.current.checkOut).toBeNull();
  });

  test("a check-out past booked nights restarts the selection there", async () => {
    const { result } = await ready();
    act(() => result.current.select(new Date(2031, 1, 7)));
    act(() => result.current.select(new Date(2031, 1, 15)));
    expect(result.current.checkIn).toEqual(new Date(2031, 1, 15));
    expect(result.current.checkOut).toBeNull();
  });

  test("prefilled dates over booked nights lose their check-out", async () => {
    const init = { checkIn: new Date(2031, 1, 8), checkOut: new Date(2031, 1, 12), adults: 1, children: 0 };
    const { result } = renderHook(() => useReservationState(L1, init), { wrapper });
    await waitFor(() => expect(result.current.blockedRanges).toHaveLength(1));
    await waitFor(() => expect(result.current.checkOut).toBeNull());
    expect(result.current.checkIn).toEqual(init.checkIn);
    expect(result.current.bookHref).toBeNull();
  });

  test("prefilled dates must be at least the listing's minimum stay to keep their check-out", async () => {
    const init = { checkIn: new Date(2031, 1, 1), checkOut: new Date(2031, 1, 3), adults: 1, children: 0 };

    const twoNights = renderHook(() => useReservationState({ ...L1, minNights: 2 }, init), { wrapper });
    const threeNights = renderHook(() => useReservationState({ ...L1, minNights: 3 }, init), { wrapper });

    expect(twoNights.result.current.checkOut).toEqual(init.checkOut);
    expect(threeNights.result.current.checkIn).toEqual(init.checkIn);
    expect(threeNights.result.current.checkOut).toBeNull();
    expect(threeNights.result.current.bookHref).toBeNull();
  });

  test("prices the picked stay with the API's quote for the whole party", async () => {
    const priceBreakdown = { lineItems: [{ label: "3 nights, priced by the API", amount: 900 }], total: 999 };
    fetchQuote.mockResolvedValue({ listingId: "l1", title: "Cabin", checkIn: "2031-02-01", checkOut: "2031-02-04", nights: 3, available: true, priceBreakdown });
    const { result } = await ready();

    act(() => result.current.select(new Date(2031, 1, 1)));
    act(() => result.current.select(new Date(2031, 1, 4)));

    await waitFor(() => expect(result.current.breakdown).toEqual(priceBreakdown));
    expect(fetchQuote).toHaveBeenCalledWith("l1", { checkIn: "2031-02-01", checkOut: "2031-02-04", guests: 1 });
  });

  test("checking out on the day a booking starts is allowed", async () => {
    const { result } = await ready();
    act(() => result.current.select(new Date(2031, 1, 7)));
    act(() => result.current.select(new Date(2031, 1, 10)));
    expect(result.current.checkOut).toEqual(new Date(2031, 1, 10));
  });
});
