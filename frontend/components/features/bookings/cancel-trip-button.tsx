"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/design-system";
import { cancelBooking } from "@/lib/bookings/actions";
import { useModalDialog } from "@/lib/hooks/use-modal-dialog";

function CancelTripDialog({ bookingId, onClose }: Readonly<{ bookingId: string; onClose: () => void }>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  // The action refreshes the page, which then shows the trip cancelled.
  const [error, cancel, busy] = useActionState(async (): Promise<string | null> => {
    const result = await cancelBooking(bookingId);
    if (!result.ok) return result.error;
    await queryClient.invalidateQueries({ queryKey: ["availability", result.data.listingId] });
    onClose();
    return null;
  }, null);

  useModalDialog(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cancel-trip-title"
      className="m-auto w-full max-w-md rounded-md bg-canvas p-0 shadow-airbnb backdrop:bg-scrim/50"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id="cancel-trip-title" className="text-title-md text-ink">Cancel this trip?</h2>
        <p className="text-body-md text-body">Your nights will be released and you won&apos;t be charged.</p>
        {error && (
          <p role="alert" className="text-body-sm text-error">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="tertiary" onClick={onClose}>Keep trip</Button>
          <Button type="button" disabled={busy} onClick={() => startTransition(cancel)}>Cancel trip</Button>
        </div>
      </div>
    </dialog>
  );
}

export function CancelTripButton({ bookingId }: Readonly<{ bookingId: string }>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" className="w-fit" onClick={() => setOpen(true)}>Cancel trip</Button>
      {open && <CancelTripDialog bookingId={bookingId} onClose={() => setOpen(false)} />}
    </>
  );
}
