import { describe, expect, test } from "vitest";
import { render, screen } from "@/lib/test-utils";
import { ServiceCard } from "./service-card";
import type { Service } from "@/lib/types";

const service: Service = {
  id: "s1", title: "Portrait session", provider: "Mara Lensworth", serviceCategory: "Photography",
  photos: ["https://example.com/s.jpg"], price: 180, rating: 4.9, reviewCount: 10, city: "Lisbon", description: "d",
};

describe("ServiceCard", () => {
  test("renders the title, provider, and price", () => {
    render(<ServiceCard service={service} />);
    expect(screen.getByText("Portrait session")).toBeInTheDocument();
    expect(screen.getByText(/Mara Lensworth/)).toBeInTheDocument();
    expect(screen.getByText(/\$180/)).toBeInTheDocument();
  });

  test("says where it is and how guests rate it, or that it's new", () => {
    const { rerender } = render(<ServiceCard service={service} />);
    expect(screen.getByText("Mara Lensworth · Lisbon")).toBeInTheDocument();
    expect(screen.getByText("4.90")).toBeInTheDocument();

    rerender(<ServiceCard service={{ ...service, rating: 0, reviewCount: 0 }} />);
    expect(screen.getByText("New")).toBeInTheDocument();
  });

  test("uses the title-md token for the title", () => {
    render(<ServiceCard service={service} />);
    expect(screen.getByText("Portrait session").className).toContain("text-title-md");
  });

  test("the photo zooms on hover without resizing the card", () => {
    render(<ServiceCard service={service} />);
    const img = screen.getByRole("img", { name: service.title });
    expect(img.className).toContain("group-hover:scale-105");
    expect(img.className).toContain("transition-transform");
  });
});
