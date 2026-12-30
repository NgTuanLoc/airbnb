import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, userEvent } from "@/lib/test-utils";
vi.mock("@/lib/api-client/availability", () => ({ fetchAvailability: () => Promise.resolve([]) }));
vi.mock("@/lib/api-client/quote", () => ({
  fetchQuote: (listingId: string, stay: { checkIn: string; checkOut: string }) => Promise.resolve({
    listingId, title: "Cabin", ...stay, nights: 1, available: true, priceBreakdown: { lineItems: [{ label: "Priced by the API", amount: 300 }, { label: "Weekly stay discount", amount: -30 }], total: 321 },
  }),
}));

import { ReservationCard } from "./reservation-card";

describe("ReservationCard", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2031, 0, 15));
  });
  afterEach(() => vi.useRealTimers());

  test("shows the nightly price and a disabled Reserve button before dates are chosen", () => {
    render(<ReservationCard pricePerNight={220} maxGuests={4} listingId="l1" />);
    expect(screen.getByText(/\$220/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reserve$/i })).toBeDisabled();
    expect(screen.queryByText(/Minimum stay/)).not.toBeInTheDocument();
  });

  test("says the listing's minimum stay and won't take a check-out inside it", async () => {
    render(<ReservationCard pricePerNight={220} maxGuests={4} listingId="l1" minNights={3} />);
    expect(screen.getByText("Minimum stay: 3 nights")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "20" }));

    expect(screen.getByRole("button", { name: "21" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "22" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "23" })).toBeEnabled();
  });

  test("says why a stay over 30 nights can't be reserved, until shorter dates are picked", async () => {
    render(<ReservationCard pricePerNight={220} maxGuests={4} listingId="l1" />);
    await userEvent.click(screen.getByRole("button", { name: "20" }));
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    await userEvent.click(screen.getByRole("button", { name: "20" }));

    expect(screen.getByRole("status")).toHaveTextContent("Stays can be at most 30 nights");
    expect(screen.getByRole("button", { name: /^reserve$/i })).toBeDisabled();
    expect(screen.queryByText(/total/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "20" }));
    await userEvent.click(screen.getByRole("button", { name: "22" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("link", { name: /^reserve$/i })).toBeInTheDocument();
  });

  test("enables Reserve and shows the API's lines, a discount as money off, and its total once a date range is selected", async () => {
    render(<ReservationCard pricePerNight={220} maxGuests={4} listingId="l1" />);
    // Pick two days in the currently displayed month (1 and 6 are safe future-or-disabled?
    // Use buttons that are enabled: choose the two largest day numbers present.
    const dayButtons = screen
      .getAllByRole("button")
      .filter((b) => /^\d+$/.test(b.textContent ?? "") && !(b as HTMLButtonElement).disabled);
    expect(dayButtons.length).toBeGreaterThanOrEqual(2);
    await userEvent.click(dayButtons[dayButtons.length - 2]);
    await userEvent.click(dayButtons[dayButtons.length - 1]);
    const reserve = screen.getByRole("link", { name: /^reserve$/i });
    expect(reserve.getAttribute("href")).toMatch(/^\/book\/l1\?checkIn=\d{4}-\d{2}-\d{2}&checkOut=\d{4}-\d{2}-\d{2}&adults=1&children=0$/);
    expect(await screen.findByText("Priced by the API")).toBeInTheDocument();
    expect(screen.getByText("Weekly stay discount").nextElementSibling).toHaveTextContent(/^-\$30$/);
    expect(screen.getByText("$321")).toBeInTheDocument();
  });
});
