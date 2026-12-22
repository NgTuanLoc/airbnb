import { expect, test, vi } from "vitest";
import { render, screen, userEvent, waitFor } from "@/lib/test-utils";
import { SessionProvider, useSessionState } from "./session-provider";

const logOut = vi.fn();
vi.mock("@/lib/auth/actions", () => ({ logOut: () => logOut() }));
const navigateTo = vi.fn();
vi.mock("@/lib/navigation", () => ({ navigateTo: (url: string) => navigateTo(url) }));
vi.mock("@/lib/api-client/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client/auth")>()),
  fetchSession: () => Promise.resolve({ id: "u1", name: "Ana", email: "ana@example.com" }),
}));

function LogOutButton() {
  const session = useSessionState();
  return <button onClick={() => void session?.logout()}>Log out {session?.user?.name}</button>;
}

test("logout ends the session through its action, then reloads the app on /", async () => {
  logOut.mockResolvedValue(undefined);
  render(
    <SessionProvider>
      <LogOutButton />
    </SessionProvider>,
  );

  await userEvent.click(await screen.findByRole("button", { name: "Log out Ana" }));

  await waitFor(() => expect(navigateTo).toHaveBeenCalledWith("/"));
  expect(logOut).toHaveBeenCalledOnce();
});
