import { describe, expect, test } from "vitest";
import { render, screen, userEvent, within } from "@/lib/test-utils";
import { PhotoTour } from "./photo-tour";

const photos = ["/a.jpg", "/b.jpg", "/c.jpg"];

describe("PhotoTour", () => {
  test("lists the rooms, each linking to its photos", () => {
    render(<PhotoTour title="Cozy cabin" photos={photos} photoRooms={["Exterior", "Kitchen", ""]} />);

    expect(screen.getByRole("link", { name: "Kitchen" })).toHaveAttribute("href", "#kitchen");
    expect(screen.getByRole("link", { name: "Exterior" })).toHaveAttribute("href", "#exterior");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Kitchen",
      "Exterior",
      "Additional photos",
    ]);
    expect(screen.getByRole("region", { name: "Kitchen" })).toHaveAttribute("id", "kitchen");
  });

  test("a photo opens the viewer on itself", async () => {
    render(<PhotoTour title="Cozy cabin" photos={photos} photoRooms={["Exterior", "Kitchen", ""]} />);

    await userEvent.click(
      within(screen.getByRole("region", { name: "Kitchen" })).getByRole("button", { name: "Open Kitchen photo 1" }),
    );

    expect(within(screen.getByRole("dialog", { name: "Photos of Cozy cabin" })).getByText("2 / 3")).toBeInTheDocument();
  });
});
