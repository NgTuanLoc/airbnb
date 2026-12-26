import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterPanel } from "./filter-panel";

describe("FilterPanel", () => {
  test("applies the entered price and stepped guests", async () => {
    const onApply = vi.fn();
    render(<FilterPanel initial={{}} onApply={onApply} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/minimum price/i), "150");
    await userEvent.click(screen.getByRole("button", { name: /increase guests/i }));
    await userEvent.click(screen.getByRole("button", { name: /show results/i }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ minPrice: 150, guests: 1 }));
  });

  test("clear all resets the draft", async () => {
    const onApply = vi.fn();
    render(<FilterPanel initial={{ minPrice: 200, guests: 3 }} onApply={onApply} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /clear all/i }));
    await userEvent.click(screen.getByRole("button", { name: /show results/i }));
    expect(onApply).toHaveBeenCalledWith({});
  });

  test("closes when the backdrop is clicked, not when its content is", async () => {
    const onClose = vi.fn();
    render(<FilterPanel initial={{}} onApply={vi.fn()} onClose={onClose} />);
    await userEvent.click(screen.getByRole("heading", { name: "Filters" }));
    expect(onClose).not.toHaveBeenCalled();
    // The backdrop is the dialog element itself, around its content.
    await userEvent.click(screen.getByRole("dialog", { name: "Filters" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("FilterPanel layout", () => {
  test("the price boxes shrink to fit the panel side by side", () => {
    render(<FilterPanel initial={{}} onApply={vi.fn()} onClose={vi.fn()} />);
    // A number box's default width would push the second one past the panel's edge.
    expect(screen.getByLabelText("Minimum price").parentElement?.className).toContain("min-w-0");
    expect(screen.getByLabelText("Maximum price").parentElement?.className).toContain("min-w-0");
  });
});
