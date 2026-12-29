import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Photo } from "./Photo";

test("a photo that doesn't load leaves an empty tile, not a broken image", () => {
  render(<Photo src="https://images.example/gone.jpg" alt="Ocean View Loft, 1 of 2" className="size-10" />);
  const photo = screen.getByRole("img", { name: "Ocean View Loft, 1 of 2" });

  fireEvent.error(photo);

  expect(screen.queryByRole("img")).toBeNull();
  expect(document.querySelector("span.size-10")).toBeInTheDocument();
});
