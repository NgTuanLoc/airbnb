import { describe, expect, test, vi } from "vitest";
import { render, screen, userEvent } from "@/lib/test-utils";
import { cities } from "@/lib/test/fixtures/cities";
import { StickyHomeSearch } from "./sticky-home-search";

// Control the collapse state directly.
const collapsed = { value: false };
vi.mock("@/lib/hooks/use-sticky-search", () => ({
  useStickySearch: () => collapsed.value,
}));

// HomeSearchBar (rendered in the expanded branch) calls useRouter; stub it.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("StickyHomeSearch", () => {
  test("shows the full search bar when not collapsed", () => {
    collapsed.value = false;
    render(<StickyHomeSearch cities={cities} />);
    expect(screen.queryByTestId("search-pill")).not.toBeInTheDocument();
    // Full bar exposes the segment buttons.
    expect(screen.getByRole("button", { name: "Where" })).toBeInTheDocument();
  });

  test("shows the compact pill when collapsed", () => {
    collapsed.value = true;
    render(<StickyHomeSearch cities={cities} />);
    expect(screen.getByTestId("search-pill")).toBeInTheDocument();
  });

  test("clicking the pill expands the full bar", async () => {
    collapsed.value = true;
    window.scrollTo = vi.fn();
    render(<StickyHomeSearch cities={cities} />);
    await userEvent.click(screen.getByTestId("search-pill"));
    expect(screen.getByRole("button", { name: "Where" })).toBeInTheDocument();
  });

  test("stays expanded (no pill) while a search panel is open, even when collapsed", async () => {
    collapsed.value = false;
    const { rerender } = render(<StickyHomeSearch cities={cities} />);
    // Open a panel via the full bar.
    await userEvent.click(screen.getByRole("button", { name: "Where" }));
    // Now the user incidentally scrolls -> hook reports collapsed.
    collapsed.value = true;
    rerender(<StickyHomeSearch cities={cities} />);
    // The full bar must remain (segments present), not the pill.
    expect(screen.queryByTestId("search-pill")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Who" })).toBeInTheDocument();
  });

  test("renders the mobile pill below md and the three-segment bar from md", () => {
    collapsed.value = false;
    render(<StickyHomeSearch cities={cities} />);
    const pill = screen.getByRole("button", { name: /start your search/i });
    expect(pill.parentElement?.className).toContain("md:hidden");
    const where = screen.getByRole("button", { name: "Where" });
    expect(where.closest(".hidden.md\\:block")).not.toBeNull();
  });
});

describe("StickyHomeSearch from a search", () => {
  test("the collapsed pill shows the search it starts from", () => {
    collapsed.value = true;
    const aspen = { destination: "Aspen", checkIn: new Date(2031, 2, 5), checkOut: new Date(2031, 2, 8), guests: { adults: 2, children: 0 } };
    render(<StickyHomeSearch cities={cities} initial={aspen} />);
    const pill = screen.getByTestId("search-pill");
    expect(pill).toHaveTextContent("Aspen");
    expect(pill).toHaveTextContent("Mar 5 – Mar 8");
    expect(pill).toHaveTextContent("2 guests");
  });
});
