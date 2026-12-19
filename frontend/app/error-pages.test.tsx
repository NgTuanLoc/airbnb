import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import ErrorPage from "./error";
import NotFound from "./not-found";

const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability/report-error", () => ({ reportError }));

beforeEach(() => reportError.mockReset());

test("the error page reports the error, offers another try and the way home, and shows no details", async () => {
  const retry = vi.fn();
  const error = new Error("secret detail");
  render(<ErrorPage error={error} retry={retry} />);

  expect(screen.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
  expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument();
  expect(reportError).toHaveBeenCalledExactlyOnceWith(error);

  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});

test("a server error's digest is shown as a code to quote: the server's log has it too", () => {
  render(<ErrorPage error={Object.assign(new Error("x"), { digest: "2338104" })} retry={vi.fn()} />);
  expect(screen.getByText("Error code: 2338104")).toBeInTheDocument();
});

test("an unknown address gets a page with the way home", () => {
  render(<NotFound />);
  expect(screen.getByRole("heading", { level: 1, name: "We can't find that page" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
});
