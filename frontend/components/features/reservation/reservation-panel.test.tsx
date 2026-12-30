import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, userEvent, within } from "@/lib/test-utils";
vi.mock("@/lib/api-client/availability", () => ({ fetchAvailability: () => Promise.resolve([]) }));

import { ReservationPanel, ReservationProvider } from "./reservation-panel";
import { StayCalendar } from "./stay-calendar";

describe("ReservationPanel", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2031, 0, 15));
  });
  afterEach(() => vi.useRealTimers());

  const bar = () => screen.getByRole("region", { name: "Reservation summary" });

  const emptyInitial = { checkIn: null, checkOut: null, adults: 1, children: 0 };

  test("the bar is mobile-only and asks for dates first", () => {
    render(<ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4} initial={emptyInitial}><ReservationPanel /></ReservationProvider>);
    expect(bar().className).toContain("md:hidden");
    expect(within(bar()).getByText("Add dates for prices")).toBeInTheDocument();
    expect(within(bar()).getByRole("button", { name: "Check availability" })).toBeInTheDocument();
  });

  test("Check availability focuses the first open day in the card", async () => {
    render(<ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4} initial={emptyInitial}><ReservationPanel /></ReservationProvider>);
    await userEvent.click(within(bar()).getByRole("button", { name: "Check availability" }));
    const firstOpenDay = document.querySelector<HTMLButtonElement>("#reserve [data-calendar-day]:not(:disabled)");
    expect(firstOpenDay).toHaveFocus();
  });

  test("picking dates in the card turns the bar into a Reserve link with the same href", async () => {
    render(<ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4} initial={emptyInitial}><ReservationPanel /></ReservationProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    const days = screen.getAllByRole("button").filter((b) => b.hasAttribute("data-calendar-day"));
    await userEvent.click(days[0]);
    await userEvent.click(days[2]);
    const links = screen.getAllByRole("link", { name: "Reserve" });
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute("href")).toBe(links[1].getAttribute("href"));
    expect(within(bar()).getByText("Feb 1 – Feb 3")).toBeInTheDocument();
  });

  test("starts from valid initial dates", () => {
    render(
      <ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4}
        initial={{ checkIn: "2031-02-01", checkOut: "2031-02-04", adults: 2, children: 0 }}><ReservationPanel /></ReservationProvider>,
    );
    expect(within(bar()).getByRole("link", { name: "Reserve" })).toHaveAttribute(
      "href", "/book/l1?checkIn=2031-02-01&checkOut=2031-02-04&adults=2&children=0",
    );
  });

  test("initial dates shorter than the listing's minimum keep only the check-in", () => {
    render(
      <ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4} minNights={3}
        initial={{ checkIn: "2031-02-01", checkOut: "2031-02-03", adults: 1, children: 0 }}><ReservationPanel /></ReservationProvider>,
    );
    expect(within(bar()).queryByRole("link", { name: "Reserve" })).not.toBeInTheDocument();
    expect(within(bar()).getByRole("button", { name: "Check availability" })).toBeInTheDocument();
  });

  test("the calendar band and the card share the dates, and the band can clear them", async () => {
    render(
      <ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4} minNights={2} initial={emptyInitial}>
        <StayCalendar city="Aspen" />
        <ReservationPanel />
      </ReservationProvider>,
    );
    const band = within(screen.getByRole("region", { name: "Select check-in date" }));
    expect(band.getByText("Minimum stay: 2 nights", { exact: false })).toBeInTheDocument();
    expect(band.getByRole("group", { name: "January 2031" })).toBeInTheDocument();
    expect(band.getByRole("group", { name: "February 2031" })).toBeInTheDocument();

    const february = within(band.getByRole("group", { name: "February 2031" }));
    await userEvent.click(february.getByRole("button", { name: "1" }));
    expect(screen.getByRole("heading", { name: "Select checkout date" })).toBeInTheDocument();
    await userEvent.click(february.getByRole("button", { name: "4" }));

    expect(screen.getByRole("heading", { name: "3 nights in Aspen" })).toBeInTheDocument();
    expect(screen.getByText("Feb 1, 2031 – Feb 4, 2031")).toBeInTheDocument();
    expect(within(bar()).getByRole("link", { name: "Reserve" })).toHaveAttribute(
      "href", "/book/l1?checkIn=2031-02-01&checkOut=2031-02-04&adults=1&children=0",
    );
    await userEvent.click(screen.getByRole("button", { name: "Clear dates" }));
    expect(screen.getByRole("heading", { name: "Select check-in date" })).toBeInTheDocument();
    expect(within(bar()).queryByRole("link", { name: "Reserve" })).not.toBeInTheDocument();
  });

  test("the band is for wide screens, where the card's calendar is a click away", () => {
    render(
      <ReservationProvider listingId="l1" pricePerNight={200} maxGuests={4} initial={emptyInitial}>
        <StayCalendar city="Aspen" />
      </ReservationProvider>,
    );
    const band = screen.getByRole("region", { name: "Select check-in date" });
    expect(band.className).toMatch(/\bhidden\b.*\blg:block\b/);
    expect(within(band).getByText("Add your travel dates for exact pricing")).toBeInTheDocument();
    expect(within(band).getByRole("button", { name: "Clear dates" })).toBeDisabled();
  });

  test("ignores initial guests above the listing's maximum", () => {
    render(
      <ReservationProvider listingId="l1" pricePerNight={200} maxGuests={2}
        initial={{ checkIn: "2031-02-01", checkOut: "2031-02-04", adults: 3, children: 1 }}><ReservationPanel /></ReservationProvider>,
    );
    expect(within(bar()).getByRole("link", { name: "Reserve" }).getAttribute("href")).toContain("adults=1&children=0");
  });
});
