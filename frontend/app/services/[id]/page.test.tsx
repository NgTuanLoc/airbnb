import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@/lib/test-utils";
import { getRepositories } from "@/lib/repositories";

vi.mock("@/components/features/listing/listing-gallery", () => ({
  ListingGallery: () => <div data-testid="gallery" />,
}));

import ServiceDetailPage from "./page";

describe("ServiceDetailPage", () => {
  test("renders the service title, provider and reviews for a known id", async () => {
    const findReviews = vi.spyOn(getRepositories().reviews, "findByListingId").mockResolvedValue([
      { id: "rs1", listingId: "s1", authorName: "Sarah", authorAvatar: "/s.jpg", date: "March 2026", rating: 5, body: "The photos are gorgeous." },
    ]);

    const ui = await ServiceDetailPage({ params: Promise.resolve({ id: "s1" }) });
    render(ui);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Mara Lensworth/)).toBeInTheDocument();
    expect(findReviews).toHaveBeenCalledWith("s1");
    expect(screen.getByText("The photos are gorgeous.")).toBeInTheDocument();
  });
});
