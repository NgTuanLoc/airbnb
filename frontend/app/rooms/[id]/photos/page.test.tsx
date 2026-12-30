import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@/lib/test-utils";
import { getRepositories } from "@/lib/repositories";
import PhotoTourPage from "./page";

afterEach(() => vi.restoreAllMocks());

describe("PhotoTourPage", () => {
  test("shows the listing's photos room by room, with the way back", async () => {
    const listing = await getRepositories().listings.findById("l1");
    vi.spyOn(getRepositories().listings, "findById").mockResolvedValue({
      ...listing!,
      photoRooms: ["Exterior", "Kitchen"],
    });

    render(await PhotoTourPage({ params: Promise.resolve({ id: "l1" }) }));

    expect(screen.getByRole("heading", { level: 1, name: "Cozy cabin in the pines" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to listing" })).toHaveAttribute("href", "/rooms/l1");
    expect(screen.getByRole("region", { name: "Kitchen" })).toBeInTheDocument();
  });

  test("calls notFound for an unknown id", async () => {
    await expect(PhotoTourPage({ params: Promise.resolve({ id: "nope" }) })).rejects.toThrow();
  });
});
