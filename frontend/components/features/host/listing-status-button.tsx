"use client";

import { startTransition, useActionState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/design-system";
import { setHostListingStatus } from "@/lib/host/actions";

export function ListingStatusButton({ listingId, status }: Readonly<{ listingId: string; status: "listed" | "unlisted" }>) {
  const queryClient = useQueryClient();
  // The action refreshes the page, which then shows the new status.
  const [error, change, pending] = useActionState(async (_: string | null, next: "listed" | "unlisted"): Promise<string | null> => {
    const result = await setHostListingStatus(listingId, next);
    if (!result.ok) return result.error;
    void queryClient.invalidateQueries({ queryKey: ["listings"] });
    void queryClient.invalidateQueries({ queryKey: ["search-listings"] });
    return null;
  }, null);
  const next = status === "listed" ? "unlisted" : "listed";

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" variant="secondary" onClick={() => startTransition(() => change(next))} disabled={pending} className="h-10 px-4">
        {status === "listed" ? "Unlist" : "Relist"}
      </Button>
      {error && <p role="alert" className="text-body-sm text-error">{error}</p>}
    </div>
  );
}
