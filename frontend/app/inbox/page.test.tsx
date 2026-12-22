import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@/lib/test-utils";

const session = vi.hoisted(() => ({ requireSession: vi.fn(), getSession: vi.fn(async () => null) }));
vi.mock("@/lib/auth/get-session", () => session);
const chat = vi.hoisted(() => ({ connectChat: vi.fn(() => new Promise(() => {})) }));
vi.mock("@/lib/chat/connection", () => chat);

import InboxPage from "./page";

beforeEach(() => {
  session.requireSession.mockResolvedValue({ id: "u-gus@example.com", name: "Gus", email: "gus@example.com" });
});

describe("InboxPage", () => {
  test("is gated: it asks for a session to come back to", async () => {
    render(await InboxPage());

    expect(session.requireSession).toHaveBeenCalledWith("/inbox");
  });

  test("connects and lists conversations", async () => {
    render(await InboxPage());

    expect(screen.getByRole("heading", { level: 1, name: "Messages" })).toBeInTheDocument();
    expect(chat.connectChat).toHaveBeenCalled();
  });
});
