import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, userEvent, waitFor, within } from "@/lib/test-utils";

const submitReview = vi.fn();
vi.mock("@/lib/reviews/actions", () => ({ submitReview: (input: unknown) => submitReview(input) }));

import { ReviewForm } from "./review-form";

const CATEGORIES = ["Cleanliness", "Accuracy", "Check-in", "Communication", "Location", "Value"];

beforeEach(() => submitReview.mockReset());

async function rate(group: string, stars: number) {
  await userEvent.click(
    within(screen.getByRole("group", { name: group })).getByRole("radio", {
      name: `${stars} star${stars === 1 ? "" : "s"}`,
    }),
  );
}

async function fillIn(skip?: string) {
  await rate("Overall", 4);
  for (const category of CATEGORIES.filter((name) => name !== skip)) await rate(category, 5);
  await userEvent.type(screen.getByRole("textbox", { name: "Your review" }), "Quiet and spotless.");
}

describe("ReviewForm", () => {
  test("asks for the stars overall and in six categories, and a few words", () => {
    render(<ReviewForm bookingId="bk_1" />);

    expect(screen.getByRole("heading", { name: "How was your stay?" })).toBeInTheDocument();
    for (const group of ["Overall", ...CATEGORIES]) {
      expect(within(screen.getByRole("group", { name: group })).getAllByRole("radio")).toHaveLength(5);
    }
    expect(screen.getByRole("textbox", { name: "Your review" })).toHaveAttribute("maxLength", "1000");
  });

  test("posts what the guest chose", async () => {
    submitReview.mockResolvedValue({ ok: true, data: null });
    render(<ReviewForm bookingId="bk_1" />);
    await fillIn();

    await userEvent.click(screen.getByRole("button", { name: "Post review" }));

    await waitFor(() =>
      expect(submitReview).toHaveBeenCalledWith({
        bookingId: "bk_1",
        rating: 4,
        cleanliness: 5,
        accuracy: 5,
        checkIn: 5,
        communication: 5,
        location: 5,
        value: 5,
        body: "Quiet and spotless.",
      }),
    );
  });

  test("a category left unrated is named, and nothing is sent", async () => {
    render(<ReviewForm bookingId="bk_1" />);
    await fillIn("Location");

    await userEvent.click(screen.getByRole("button", { name: "Post review" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Rate the location");
    expect(submitReview).not.toHaveBeenCalled();
  });

  test("shows why the API refused, keeping what was written", async () => {
    submitReview.mockResolvedValue({ ok: false, error: "Reviews close 14 days after checkout." });
    render(<ReviewForm bookingId="bk_1" />);
    await fillIn();

    await userEvent.click(screen.getByRole("button", { name: "Post review" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Reviews close 14 days after checkout.");
    expect(screen.getByRole("textbox", { name: "Your review" })).toHaveValue("Quiet and spotless.");
  });
});
