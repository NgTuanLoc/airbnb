import "@testing-library/jest-dom/vitest";
// Before React DOM loads: see the file.
import "./lib/test-animation-event";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => cleanup());

// Tests run outside a Next request, where headers() throws. Files that need more mock it themselves.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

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
