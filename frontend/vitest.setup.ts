import "@testing-library/jest-dom/vitest";
// Before React DOM loads: see the file.
import "./lib/test-animation-event";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => cleanup());

// Tests run outside a Next request, where headers() throws. Files that need more mock it themselves.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
// connection() holds a prerender until a request comes and throws outside Next: a unit test is always a request.
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: vi.fn(async () => {}) }));

// The app reads its data and sessions from the API. Unit tests get in-memory fakes instead (lib/test/fakes); a test of
// the real module unmocks it.
vi.mock("@/lib/repositories", () => import("@/lib/test/fakes/repositories"));
vi.mock("@/lib/auth/gateway", () => import("@/lib/test/fakes/auth-gateway"));

// jsdom has no modal <dialog> API; this is enough of it for components that open one.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}
