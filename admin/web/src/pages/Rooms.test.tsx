import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { freshRoom, listings, NOW, stays } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

function stubRooms(total?: number, rooms = listings) {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/listings": listAnswer(rooms, { total }),
    "/api/admin/stays": stays,
  });
}

const callsTo = (calls: URL[], path: string) => calls.filter((url) => url.pathname === path);

test("room cards show the photo, title, city, price, rating and next 30 nights, and which rooms are unlisted", async () => {
  const api = stubRooms();
  renderApp("/rooms");

  const loft = await screen.findByRole("article", { name: "Ocean View Loft" });
  expect(within(loft).getByRole("link", { name: "Ocean View Loft" })).toHaveAttribute("href", "/rooms/l1");
  expect(loft.querySelector("img")).toHaveAttribute("src", "https://images.example/l1-1.jpg");
  for (const text of ["Lisbon, Portugal", "$240 a night", "Rated 4.9"]) expect(loft).toHaveTextContent(text);
  expect(await within(loft).findByText("2 of 30 nights booked")).toBeInTheDocument();
  expect(within(loft).queryByText("Listed")).toBeNull();

  const cabin = screen.getByRole("article", { name: "Cozy cabin in the pines" });
  expect(within(cabin).getByText("Unlisted")).toBeInTheDocument();
  expect(within(cabin).getByText("0 of 30 nights booked")).toBeInTheDocument();

  const span = callsTo(api.calls, "/api/admin/stays")[0].searchParams;
  expect([span.get("from"), span.get("to")]).toEqual(["2026-12-27", "2027-01-26"]);
});

test("a room without photos or reviews reads as new on its card and in the table", async () => {
  stubRooms(undefined, { ...listings, data: [freshRoom] });
  const { user } = renderApp("/rooms");

  const card = await screen.findByRole("article", { name: "Garden studio" });
  expect(card).toHaveTextContent("New");
  expect(card.querySelector("img")).toBeNull();

  await user.click(screen.getByRole("button", { name: "Table" }));
  const table = await screen.findByRole("table", { name: "Rooms" });
  const row = within(table).getByRole("row", { name: /Garden studio/ });
  expect(row).toHaveTextContent("New");
  expect(row).not.toHaveTextContent("0.0");
});

test("rooms search and filter by status through the URL", async () => {
  const api = stubRooms();
  const { router, user } = renderApp("/rooms");
  await screen.findByRole("article", { name: "Cozy cabin in the pines" });
  const statuses = screen.getByRole("navigation", { name: "Status" });
  expect(within(statuses).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");

  await user.type(screen.getByRole("searchbox", { name: "Search rooms" }), "loft");

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "loft" }));
  await vi.waitFor(() =>
    expect(callsTo(api.calls, "/api/admin/listings").at(-1)?.searchParams.get("search")).toBe("loft"),
  );
  await vi.waitFor(() => expect(screen.queryByRole("article", { name: "Cozy cabin in the pines" })).toBeNull());

  await user.click(within(statuses).getByRole("link", { name: "Unlisted" }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "loft", status: "unlisted" }));
  expect(within(statuses).getByRole("link", { name: "Unlisted" })).toHaveAttribute("aria-current", "page");
  await vi.waitFor(() =>
    expect(callsTo(api.calls, "/api/admin/listings").at(-1)?.searchParams.get("status")).toBe("unlisted"),
  );
  expect(await screen.findByText("No rooms match.")).toBeInTheDocument();
});

test("the view switches between pictures and the table through the URL", async () => {
  stubRooms();
  const { router, user } = renderApp("/rooms");
  const view = await screen.findByRole("group", { name: "View" });
  expect(within(view).getByRole("button", { name: "Pictures" })).toHaveAttribute("aria-pressed", "true");

  await user.click(within(view).getByRole("button", { name: "Table" }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ view: "table" }));
  expect(await screen.findByRole("table", { name: "Rooms" })).toBeInTheDocument();
  expect(within(view).getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true");

  await user.click(within(view).getByRole("button", { name: "Pictures" }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(await screen.findByRole("article", { name: "Ocean View Loft" })).toBeInTheDocument();
});

test("the rooms table shows photo, title, city, price, rating and status, and pages, keeping the status pill current", async () => {
  const api = stubRooms(120);
  const { router, user } = renderApp("/rooms?view=table&status=listed");

  const title = await screen.findByRole("link", { name: "Ocean View Loft" });
  expect(title).toHaveAttribute("href", "/rooms/l1");
  const row = title.closest("tr") as HTMLElement;
  // The thumbnail is decorative (alt ""), beside the title that names the room.
  expect(row.querySelector("img")).toHaveAttribute("src", "https://images.example/l1-1.jpg");
  for (const text of ["Lisbon, Portugal", "$240", "4.9", "(128)", "Listed"]) expect(row).toHaveTextContent(text);

  const pages = screen.getByRole("navigation", { name: "Pagination" });
  expect(pages).toHaveTextContent("1–50 of 120");
  expect(within(pages).getByRole("button", { name: "Previous" })).toBeDisabled();
  await user.click(within(pages).getByRole("button", { name: "Next" }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ view: "table", status: "listed", page: 2 }));
  await vi.waitFor(() => expect(callsTo(api.calls, "/api/admin/listings").at(-1)?.searchParams.get("page")).toBe("2"));
  await vi.waitFor(() =>
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("51–100 of 120"),
  );
  const statuses = screen.getByRole("navigation", { name: "Status" });
  expect(within(statuses).getByRole("link", { name: "Listed" })).toHaveAttribute("aria-current", "page");
  expect(within(statuses).getByRole("link", { name: "All" })).toHaveAttribute("href", "/rooms?view=table");
});
