import { useEffect, useEffectEvent, type RefObject } from "react";

/**
 * Opens a native <dialog> as a modal on mount (focus trap, Escape, a backdrop and an inert page), calls `onClose` once it
 * closes, and hands focus back to what opened it when it goes.
 *
 * Cache Components keep a page hidden for Back instead of unmounting it: the dialog closes while its page is hidden, or
 * the page on screen would stay inert behind it, and opens again with its page.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement | null>, onClose: () => void): void {
  // The close event is queued: one from closing as the page hid arrives after strict mode's remount opened it again.
  const closed = useEffectEvent(() => {
    if (!dialogRef.current?.open) onClose();
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.addEventListener("close", closed);
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.removeEventListener("close", closed);
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [dialogRef]);
}
