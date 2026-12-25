import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@/lib/test-utils";

const gateway = vi.hoisted(() => ({ activity: vi.fn() }));
vi.mock("@/lib/auth/gateway", () => ({ getAuthGateway: () => gateway }));
const log = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock("@/lib/observability/log", () => log);

import { RecentActivity } from "./recent-activity";

const names = { google: "Google", "sso-acme": "Acme Corp" };
const recentActivity = () => RecentActivity({ token: "tok_abc", context: { clientIp: "203.0.113.7" }, names });
const rows = () => screen.getAllByRole("listitem").map((item) => Array.from(item.querySelectorAll("p"), (p) => p.textContent));

beforeEach(() => {
  gateway.activity.mockReset();
  log.logError.mockReset();
});

describe("RecentActivity", () => {
  test("lists the account's events in words, newest first, with when and from where", async () => {
    gateway.activity.mockResolvedValue([
      { action: "account.signed-in", occurredAt: "2031-01-02T09:30:00+00:00", method: "sso-acme", ip: "203.0.113.7" },
      { action: "account.connection-removed", occurredAt: "2031-01-02T09:00:00+00:00", method: "github" },
      { action: "account.connection-added", occurredAt: "2031-01-01T12:00:00+00:00", method: "google" },
      { action: "account.signed-out", occurredAt: "2031-01-01T11:00:00+00:00" },
      { action: "account.signed-in", occurredAt: "2031-01-01T10:05:00+00:00", method: "password", ip: "198.51.100.4" },
      { action: "account.registered", occurredAt: "2031-01-01T10:04:00+00:00", method: "password" },
    ]);

    render(await recentActivity());

    expect(gateway.activity).toHaveBeenCalledWith("tok_abc", { clientIp: "203.0.113.7" });
    expect(rows()).toEqual([
      ["Logged in with Acme Corp", "Jan 2, 2031, 09:30 UTC · 203.0.113.7"],
      ["Disconnected GitHub", "Jan 2, 2031, 09:00 UTC"],
      ["Connected Google", "Jan 1, 2031, 12:00 UTC"],
      ["Logged out", "Jan 1, 2031, 11:00 UTC"],
      ["Logged in with your password", "Jan 1, 2031, 10:05 UTC · 198.51.100.4"],
      ["Account created", "Jan 1, 2031, 10:04 UTC"],
    ]);
    expect(screen.getAllByRole("listitem")[0].querySelector("time")).toHaveAttribute("dateTime", "2031-01-02T09:30:00+00:00");
  });

  test("an account made with a provider says which, and an event it doesn't know is left out", async () => {
    gateway.activity.mockResolvedValue([
      { action: "account.password-changed", occurredAt: "2031-01-01T10:06:00+00:00" },
      { action: "account.registered", occurredAt: "2031-01-01T10:05:00+00:00", method: "google" },
    ]);

    render(await recentActivity());

    expect(rows()).toEqual([["Account created with Google", "Jan 1, 2031, 10:05 UTC"]]);
  });

  test("an account with nothing recorded says so", async () => {
    gateway.activity.mockResolvedValue([]);

    render(await recentActivity());

    expect(screen.getByText("No activity yet.")).toBeInTheDocument();
  });

  test.each([
    ["the audit trail can't answer", () => gateway.activity.mockRejectedValue(new Error("GET /api/auth/activity failed with 503"))],
    ["the session is gone", () => gateway.activity.mockResolvedValue(null)],
  ])("says it isn't available when %s", async (_, arrange) => {
    arrange();

    render(await recentActivity());

    expect(screen.getByText("Your recent activity isn't available right now.")).toBeInTheDocument();
  });

  test("logs why it isn't available", async () => {
    const failure = new Error("GET /api/auth/activity failed with 503");
    gateway.activity.mockRejectedValue(failure);

    render(await recentActivity());

    expect(log.logError).toHaveBeenCalledWith("Reading the account's recent activity failed", failure);
  });
});
