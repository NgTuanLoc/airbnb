import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@/lib/test-utils";
import { getRepositories } from "@/lib/repositories";

vi.mock("@/components/features/listing/listing-gallery", () => ({
  ListingGallery: () => <div data-testid="gallery" />,
}));

import ExperienceDetailPage from "./page";

describe("ExperienceDetailPage", () => {
  test("renders the experience title and per-person price for a known id", async () => {
    const ui = await ExperienceDetailPage({ params: Promise.resolve({ id: "e1" }) });
    render(ui);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/per person/i)).toBeInTheDocument();
  });

  test("an experience without reviews says so instead of showing a 0.00 rating", async () => {
    const { experiences, reviews } = getRepositories();
    const experience = (await experiences.findById("e1"))!;
    vi.spyOn(experiences, "findById").mockResolvedValue({ ...experience, rating: 0, reviewCount: 0 });
    vi.spyOn(reviews, "findByListingId").mockResolvedValue([]);

    render(await ExperienceDetailPage({ params: Promise.resolve({ id: "e1" }) }));

    expect(screen.getByText("New · No reviews yet")).toBeInTheDocument();
    expect(screen.queryByText("0.00")).not.toBeInTheDocument();
  });
});
