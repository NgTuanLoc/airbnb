import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, userEvent, waitFor } from "@/lib/test-utils";
import type { Connection } from "@/lib/auth/gateway";
import { ConnectedAccounts } from "./connected-accounts";

const api = vi.hoisted(() => ({ startOAuth: vi.fn(), disconnectProvider: vi.fn() }));
vi.mock("@/lib/auth/actions", () => api);
const navigateTo = vi.fn();
vi.mock("@/lib/navigation", () => ({ navigateTo: (url: string) => navigateTo(url) }));

const google: Connection = { provider: "google", name: "Google", kind: "social", email: "ana@gmail.com", connectedAt: "2031-01-01T00:00:00Z" };
const github: Connection = { provider: "github", name: "GitHub", kind: "social" };
const acme: Connection = { provider: "sso-acme", name: "Acme Corp", kind: "sso" };

beforeEach(() => {
  navigateTo.mockReset();
  api.startOAuth.mockReset();
  api.disconnectProvider.mockReset();
});

describe("ConnectedAccounts", () => {
  test("shows each provider as connected or not, and labels SSO", () => {
    render(<ConnectedAccounts connections={[google, github, acme]} hasPassword />);
    expect(screen.getByText("Connected as ana@gmail.com")).toBeInTheDocument();
    expect(screen.getAllByText("Not connected")).toHaveLength(2);
    expect(screen.getByText("Acme Corp (SSO)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect Google" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Connect GitHub" })).toBeEnabled();
  });

  test("Connect starts a connect flow and sends the browser to the provider", async () => {
    api.startOAuth.mockResolvedValue({ ok: true, data: "https://github.com/login/oauth/authorize?x=1" });
    render(<ConnectedAccounts connections={[google, github]} hasPassword />);

    await userEvent.click(screen.getByRole("button", { name: "Connect GitHub" }));

    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith("https://github.com/login/oauth/authorize?x=1"));
    expect(api.startOAuth).toHaveBeenCalledWith({ provider: "github", link: true });
  });

  test("Disconnect removes the connection (the action refreshes the page)", async () => {
    api.disconnectProvider.mockResolvedValue({ ok: true, data: null });
    render(<ConnectedAccounts connections={[google, github]} hasPassword />);

    await userEvent.click(screen.getByRole("button", { name: "Disconnect Google" }));

    await waitFor(() => expect(api.disconnectProvider).toHaveBeenCalledWith("google"));
    expect(screen.getByRole("button", { name: "Disconnect Google" })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("without a password, the only connected provider can't be disconnected", () => {
    render(<ConnectedAccounts connections={[google, github]} hasPassword={false} />);
    expect(screen.getByRole("button", { name: "Disconnect Google" })).toBeDisabled();
    expect(screen.getByText("Connect another account before disconnecting this one.")).toBeInTheDocument();
  });

  test("a refused disconnect shows why", async () => {
    api.disconnectProvider.mockResolvedValue({ ok: false, error: "Connect another sign-in method before disconnecting your only one." });
    render(<ConnectedAccounts connections={[google]} hasPassword />);

    await userEvent.click(screen.getByRole("button", { name: "Disconnect Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Connect another sign-in method before disconnecting your only one.");
  });
});
