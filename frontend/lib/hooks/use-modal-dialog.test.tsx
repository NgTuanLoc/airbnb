import { Activity, useRef } from "react";
import { expect, test, vi } from "vitest";
import { render } from "@/lib/test-utils";
import { useModalDialog } from "./use-modal-dialog";

function Modal({ onClose }: Readonly<{ onClose: () => void }>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useModalDialog(dialogRef, onClose);
  return <dialog ref={dialogRef} aria-label="Photos" />;
}

const dialog = () => document.querySelector("dialog")!;

test("opens as a modal and tells its owner once it closes", () => {
  const onClose = vi.fn();
  render(<Modal onClose={onClose} />);
  expect(dialog().open).toBe(true);

  dialog().close();

  expect(onClose).toHaveBeenCalledOnce();
});

test("closes while its page is hidden, so the page on screen isn't left inert, and opens again with it", () => {
  const onClose = vi.fn();
  const page = (mode: "visible" | "hidden") => <Activity mode={mode}><Modal onClose={onClose} /></Activity>;
  const { rerender } = render(page("visible"));

  rerender(page("hidden"));
  expect(dialog().open).toBe(false);

  rerender(page("visible"));
  expect(dialog().open).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
});

test("ignores a close event that arrives once it's open again (strict mode remounts at once; the event is queued)", () => {
  const onClose = vi.fn();
  render(<Modal onClose={onClose} />);

  dialog().dispatchEvent(new Event("close"));

  expect(onClose).not.toHaveBeenCalled();
});
