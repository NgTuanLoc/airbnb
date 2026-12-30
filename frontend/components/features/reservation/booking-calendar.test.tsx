import { describe, expect, test, vi } from "vitest";
import { render, screen, within } from "@/lib/test-utils";
import userEvent from "@testing-library/user-event";
import { BookingCalendar } from "./booking-calendar";

// June 2026 has 30 days; min date well in the past so all days are enabled.
const month = new Date(2026, 5, 1);
const minDate = new Date(2026, 0, 1);

describe("BookingCalendar", () => {
  test("renders every day of the displayed month", () => {
    render(<BookingCalendar month={month} checkIn={null} checkOut={null} minDate={minDate} onSelect={vi.fn()} onMonthChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "30" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "31" })).not.toBeInTheDocument();
  });

  test("calls onSelect with the clicked date", async () => {
    const onSelect = vi.fn();
    render(<BookingCalendar month={month} checkIn={null} checkOut={null} minDate={minDate} onSelect={onSelect} onMonthChange={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "10" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    const arg = onSelect.mock.calls[0][0] as Date;
    expect(arg.getFullYear()).toBe(2026);
    expect(arg.getMonth()).toBe(5);
    expect(arg.getDate()).toBe(10);
  });

  test("advances the month when the next control is pressed", async () => {
    const onMonthChange = vi.fn();
    render(<BookingCalendar month={month} checkIn={null} checkOut={null} minDate={minDate} onSelect={vi.fn()} onMonthChange={onMonthChange} />);
    await userEvent.click(screen.getByRole("button", { name: /next month/i }));
    const arg = onMonthChange.mock.calls[0][0] as Date;
    expect(arg.getMonth()).toBe(6);
  });
});

describe("BookingCalendar over two months", () => {
  test("shows the month and the next side by side, both paged together", async () => {
    const onMonthChange = vi.fn();
    render(<BookingCalendar month={month} months={2} checkIn={null} checkOut={null} minDate={minDate} onSelect={vi.fn()} onMonthChange={onMonthChange} />);

    const june = screen.getByRole("group", { name: "June 2026" });
    const july = screen.getByRole("group", { name: "July 2026" });
    expect(within(june).queryByRole("button", { name: "31" })).not.toBeInTheDocument();
    expect(within(july).getByRole("button", { name: "31" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /next month/i })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: /next month/i }));
    expect((onMonthChange.mock.calls[0][0] as Date).getMonth()).toBe(6);
  });
});

describe("BookingCalendar with a minimum stay", () => {
  test("while choosing a check-out, the days inside the minimum are disabled", () => {
    render(
      <BookingCalendar month={new Date(2031, 1, 1)} checkIn={new Date(2031, 1, 7)} checkOut={null} minDate={new Date(2031, 0, 1)}
        minNights={3} onSelect={vi.fn()} onMonthChange={vi.fn()} />,
    );

    for (const day of ["8", "9"]) expect(screen.getByRole("button", { name: day })).toBeDisabled();
    // Three nights out is fine, and an earlier day starts over.
    expect(screen.getByRole("button", { name: "10" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "6" })).toBeEnabled();
  });
});

describe("BookingCalendar with booked nights", () => {
  const feb = new Date(2031, 1, 1);
  const early = new Date(2031, 0, 1);
  const blockedRanges = [{ checkIn: "2031-02-10", checkOut: "2031-02-13" }];
  const renderFeb = (checkIn: Date | null) =>
    render(<BookingCalendar month={feb} checkIn={checkIn} checkOut={null} minDate={early} blockedRanges={blockedRanges} onSelect={vi.fn()} onMonthChange={vi.fn()} />);

  test("disables booked nights but not the check-out day", () => {
    renderFeb(null);
    for (const day of ["10", "11", "12"]) expect(screen.getByRole("button", { name: day })).toBeDisabled();
    expect(screen.getByRole("button", { name: "9" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "13" })).toBeEnabled();
  });

  test("while choosing a check-out, the day a booking starts is enabled", () => {
    renderFeb(new Date(2031, 1, 7));
    expect(screen.getByRole("button", { name: "10" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "11" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "12" })).toBeDisabled();
  });
});
