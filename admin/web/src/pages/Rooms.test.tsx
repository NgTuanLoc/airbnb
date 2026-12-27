import { screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { listings } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

function stubRooms(total?: number) {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/listings": listAnswer(listings, { total }),
  });
}

const listingCalls = (calls: URL[]) => calls.filter((url) => url.pathname === "/api/admin/listings");

test("rooms search and filter through the URL", async () => {
  const api = stubRooms();
  const { router, user } = renderApp("/rooms");
  await screen.findByRole("link", { name: "Cozy cabin in the pines" });

  await user.type(screen.getByRole("searchbox", { name: "Search rooms" }), "loft");

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "loft" }));
  expect(listingCalls(api.calls).at(-1)?.searchParams.get("search")).toBe("loft");
  await vi.waitFor(() => expect(screen.queryByRole("link", { name: "Cozy cabin in the pines" })).toBeNull());

  await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "unlisted");

  await vi.waitFor(() =>
    expect(router.state.location.search).toEqual({
      search: "loft",
      status: "unlisted",
    }),
  );
  expect(listingCalls(api.calls).at(-1)?.searchParams.get("status")).toBe("unlisted");
  expect(await screen.findByText("No rooms match.")).toBeInTheDocument();
});

test("the rooms table shows photo, title, city, price, rating and status, and pages", async () => {
  const api = stubRooms(120);
  const { router, user } = renderApp("/rooms");

  const title = await screen.findByRole("link", { name: "Ocean View Loft" });
  expect(title).toHaveAttribute("href", "/rooms/l1");
  const row = title.closest("tr") as HTMLElement;
  // The thumbnail is decorative (alt ""), beside the title that names the room.
  expect(row.querySelector("img")).toHaveAttribute("src", "https://images.example/l1-1.jpg");
  for (const text of ["Lisbon, Portugal", "$240", "4.9", "(128)", "Listed"]) expect(row).toHaveTextContent(text);
  expect(
    within(screen.getByRole("link", { name: "Cozy cabin in the pines" }).closest("tr") as HTMLElement).getByText(
      "Unlisted",
    ),
  ).toBeInTheDocument();

  const pages = screen.getByRole("navigation", { name: "Pagination" });
  expect(pages).toHaveTextContent("1–50 of 120");
  expect(within(pages).getByRole("button", { name: "Previous" })).toBeDisabled();
  await user.click(within(pages).getByRole("button", { name: "Next" }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ page: 2 }));
  expect(listingCalls(api.calls).at(-1)?.searchParams.get("page")).toBe("2");
  await vi.waitFor(() =>
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("51–100 of 120"),
  );
});
