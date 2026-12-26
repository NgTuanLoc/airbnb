import { Activity } from "react";
import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, userEvent, fireEvent } from "@/lib/test-utils";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

import { cities } from "@/lib/test/fixtures/cities";
import { HomeSearchBar } from "./home-search-bar";

const oslo = { id: "oslo", name: "Oslo", subLabel: "Cabin rentals", image: "https://images.unsplash.com/photo-1?w=600&q=80", listingCount: 3 };

beforeEach(() => {
  push.mockClear();
});

describe("HomeSearchBar", () => {
  test("opens the destination panel when Where is clicked", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    expect(screen.getByRole("textbox", { name: "Where to?" })).toBeInTheDocument();
  });

  test("suggests the cities it is given", async () => {
    render(<HomeSearchBar cities={[oslo]} />);
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    expect(screen.getByRole("button", { name: "Oslo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lisbon" })).not.toBeInTheDocument();
  });

  test("selecting a destination updates the Where display", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    await userEvent.click(screen.getByRole("button", { name: "Lisbon" }));
    expect(screen.getByRole("button", { name: "Where" }).textContent).toContain("Lisbon");
  });

  test("Escape closes the open panel", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    expect(screen.getByRole("textbox", { name: "Where to?" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("textbox", { name: "Where to?" })).not.toBeInTheDocument();
  });

  test("the open panel is closed when its page shows again (Cache Components keep a page hidden for Back)", async () => {
    const page = (mode: "visible" | "hidden") => <Activity mode={mode}><HomeSearchBar cities={cities} /></Activity>;
    const { rerender } = render(page("visible"));
    await userEvent.click(screen.getByRole("button", { name: "Where" }));

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByRole("textbox", { name: "Where to?" })).not.toBeInTheDocument();
  });

  test("increasing guests updates the Who display", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Who" }));
    await userEvent.click(screen.getByRole("button", { name: "Increase adults" }));
    expect(screen.getByRole("button", { name: "Who" }).textContent).toContain("1 guest");
  });

  test("search with no input routes to /s/anywhere", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(push).toHaveBeenCalledWith("/s/anywhere");
  });

  test("search with a destination and guests builds the URL", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    await userEvent.click(screen.getByRole("button", { name: "Lisbon" }));
    await userEvent.click(screen.getByRole("button", { name: "Who" }));
    await userEvent.click(screen.getByRole("button", { name: "Increase adults" }));
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(push).toHaveBeenCalledWith("/s/Lisbon?guests=1");
  });

  test("date range selection appends checkIn and checkOut to the pushed URL", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "When" }));

    // Navigate to next month so all days are safely past today's minDate
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));

    // Determine the month we navigated to from the calendar heading
    const monthHeading = screen.getByText(/\w+ \d{4}/);
    const [monthName, yearStr] = monthHeading.textContent!.split(" ");
    const year = parseInt(yearStr, 10);
    const monthIndex = new Date(`${monthName} 1, ${year}`).getMonth();

    // Select day 10 then day 20 (both are in a future month, so enabled)
    await userEvent.click(screen.getByRole("button", { name: "10" }));
    await userEvent.click(screen.getByRole("button", { name: "20" }));

    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(push).toHaveBeenCalledTimes(1);

    const checkInISO = `${year}-${String(monthIndex + 1).padStart(2, "0")}-10`;
    const checkOutISO = `${year}-${String(monthIndex + 1).padStart(2, "0")}-20`;
    expect(push).toHaveBeenCalledWith(
      `/s/anywhere?checkIn=${checkInISO}&checkOut=${checkOutISO}`,
    );
  });

  test("selecting only a check-in appends checkIn but not checkOut", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "When" }));

    // Navigate to next month so all days are safely past today's minDate
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));

    // Click a single day — no second selection
    await userEvent.click(screen.getByRole("button", { name: "15" }));

    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(push).toHaveBeenCalledTimes(1);
    const url = push.mock.calls[0][0] as string;
    expect(url).toContain("checkIn=");
    expect(url).not.toContain("checkOut=");
  });

  test("mousedown outside the search bar closes an open panel", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    expect(screen.getByRole("textbox", { name: "Where to?" })).toBeInTheDocument();

    fireEvent.mouseDown(document.body);

    expect(screen.queryByRole("textbox", { name: "Where to?" })).not.toBeInTheDocument();
  });
});

describe("HomeSearchBar panels", () => {
  test("the guests panel opens under Who, at the bar's right end", async () => {
    render(<HomeSearchBar cities={cities} />);
    await userEvent.click(screen.getByRole("button", { name: "Who" }));
    const panel = screen.getByRole("button", { name: "Increase adults" }).closest(".search-pop-in");
    expect(panel?.className).toContain("right-0");
    expect(panel?.className).not.toContain("left-0");
  });
});

describe("HomeSearchBar from a search", () => {
  test("starts from the search it's given", async () => {
    const aspen = { destination: "Aspen", checkIn: new Date(2031, 2, 5), checkOut: new Date(2031, 2, 8), guests: { adults: 2, children: 0 } };
    render(<HomeSearchBar cities={cities} initial={aspen} />);
    expect(screen.getByRole("button", { name: "Where" })).toHaveTextContent("Aspen");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(push).toHaveBeenCalledWith("/s/Aspen?guests=2&checkIn=2031-03-05&checkOut=2031-03-08");
  });
});
