"use client";

import { useState } from "react";
import { Heart, Share } from "lucide-react";
import { useWishlistHearts } from "@/components/features/wishlists/wishlist-hearts";
import type { Listing } from "@/lib/types";

// Icon circles on phones; from md the underlined label shows beside the icon.
const actionClass =
  "flex size-10 items-center justify-center gap-2 rounded-full text-ink hover:bg-surface-soft md:w-auto md:rounded-sm md:px-3";
const labelClass = "sr-only text-title-sm underline md:not-sr-only";
const STATUS_MS = 2000;

/** Share and Save, beside a listing's title. */
export function ListingActions({ listing }: Readonly<{ listing: Listing }>) {
  const hearts = useWishlistHearts();
  const [status, setStatus] = useState("");
  const saved = hearts?.savedIds.has(listing.id) ?? false;

  async function share() {
    const url = `${window.location.origin}/rooms/${listing.id}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: listing.title, url });
        return;
      } catch (error) {
        // Closing the share sheet isn't a failure; anything else falls back to copying the link.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied");
    } catch {
      setStatus("Couldn't copy the link");
    }
    setTimeout(() => setStatus(""), STATUS_MS);
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      <output className="text-body-sm text-muted">{status}</output>
      <button type="button" onClick={() => void share()} className={actionClass}>
        <Share aria-hidden className="size-4" />
        <span className={labelClass}>Share</span>
      </button>
      {hearts && (
        <button type="button" onClick={() => hearts.toggle(listing)} className={actionClass}>
          <Heart
            aria-hidden
            className="size-4"
            fill={saved ? "var(--color-rausch)" : "none"}
            stroke={saved ? "var(--color-rausch)" : "currentColor"}
          />
          <span className={labelClass}>{saved ? "Saved" : "Save"}</span>
        </button>
      )}
    </div>
  );
}
