import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@/lib/test-utils";
import { cities } from "@/lib/test/fixtures/cities";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("guests=2&checkIn=2031-03-05&checkOut=2031-03-08"),
}));
vi.mock("@/lib/hooks/use-sticky-search", () => ({ useStickySearch: () => false }));

import { ResultsSearchBar } from "./results-search-bar";

describe("ResultsSearchBar", () => {
  test("starts the search from the results page's address, on phones and from md", () => {
    render(<ResultsSearchBar cities={cities} location="Aspen" />);
    expect(screen.getByRole("button", { name: /Aspen/ })).toHaveTextContent("Mar 5 – Mar 8 · 2 guests");
    expect(screen.getByRole("button", { name: "Where" })).toHaveTextContent("Aspen");
  });
});
