import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, userEvent, waitFor, within } from "@/lib/test-utils";

const cancelBooking = vi.fn();
vi.mock("@/lib/bookings/actions", () => ({ cancelBooking: (id: string) => cancelBooking(id) }));

import { CancelTripButton } from "./cancel-trip-button";

beforeEach(() => {
  cancelBooking.mockReset();
});

const open = () => userEvent.click(screen.getByRole("button", { name: "Cancel trip" }));

describe("CancelTripButton", () => {
  test("opens a confirmation dialog", async () => {
    render(<CancelTripButton bookingId="bk_1" />);
    await open();
    expect(screen.getByRole("dialog", { name: "Cancel this trip?" })).toBeInTheDocument();
  });

  test("keeping the trip closes the dialog without calling the API", async () => {
    render(<CancelTripButton bookingId="bk_1" />);
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Keep trip" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cancelBooking).not.toHaveBeenCalled();
  });

  test("confirming cancels the booking (the action refreshes the page) and closes the dialog", async () => {
    cancelBooking.mockResolvedValue({ ok: true, data: { listingId: "l9" } });
    render(<CancelTripButton bookingId="bk_1" />);
    await open();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel trip" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(cancelBooking).toHaveBeenCalledWith("bk_1");
  });

  test("confirming invalidates the listing's availability", async () => {
    cancelBooking.mockResolvedValue({ ok: true, data: { listingId: "l9" } });
    const { queryClient } = render(<CancelTripButton bookingId="bk_1" />);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await open();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel trip" }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["availability", "l9"] }));
  });

  test("shows why a cancel failed", async () => {
    cancelBooking.mockResolvedValueOnce({ ok: false, error: "This trip has already started" });
    render(<CancelTripButton bookingId="bk_1" />);
    await open();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel trip" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This trip has already started");
    expect(screen.getByRole("dialog", { name: "Cancel this trip?" })).toBeInTheDocument();
  });
});
