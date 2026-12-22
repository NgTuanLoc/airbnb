import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, userEvent, waitFor } from "@/lib/test-utils";
import { LoginForm } from "./login-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const logIn = vi.fn();
vi.mock("@/lib/auth/actions", () => ({ logIn: (input: unknown) => logIn(input) }));

const user = { id: "u-a@b.com", name: "a", email: "a@b.com" };

beforeEach(() => {
  push.mockReset();
  logIn.mockReset();
});

async function fillAndSubmit(email: string) {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.type(screen.getByLabelText("Password"), "supersecret");
  await userEvent.click(screen.getByRole("button", { name: "Log in" }));
}

describe("LoginForm", () => {
  test("shows a validation error for an invalid email and does not call the API", async () => {
    render(<LoginForm />);
    await fillAndSubmit("nope");
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(logIn).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  test("logs in and navigates home by default", async () => {
    logIn.mockResolvedValue({ ok: true, data: user });
    render(<LoginForm />);
    await fillAndSubmit("a@b.com");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(logIn).toHaveBeenCalledWith({ email: "a@b.com", password: "supersecret" });
  });

  test("is busy while the action runs", async () => {
    // Settled before the test ends: React holds every later transition until a pending action finishes.
    let finish: (result: unknown) => void = () => {};
    logIn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<LoginForm />);
    await fillAndSubmit("a@b.com");
    expect(await screen.findByRole("button", { name: "Logging in…" })).toBeDisabled();

    finish({ ok: false, error: "Email or password is incorrect" });
    expect(await screen.findByRole("button", { name: "Log in" })).toBeEnabled();
  });

  test("goes back to the next path after logging in", async () => {
    logIn.mockResolvedValue({ ok: true, data: user });
    render(<LoginForm next="/trips" />);
    await fillAndSubmit("a@b.com");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/trips"));
  });

  test("shows the refusal and stays on the page, keeping what was typed", async () => {
    logIn.mockResolvedValue({ ok: false, error: "Email or password is incorrect" });
    render(<LoginForm />);
    await fillAndSubmit("a@b.com");
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect");
    expect(screen.getByLabelText("Email")).toHaveValue("a@b.com");
    expect(push).not.toHaveBeenCalled();
  });

  test("keeps the next path through a submit before hydration", () => {
    const { container } = render(<LoginForm next="/trips" />);
    expect(container.querySelector('input[type="hidden"][name="next"]')).toHaveValue("/trips");
  });
});
