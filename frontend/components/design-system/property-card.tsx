"use client";

import type { Ref } from "react";
import type { Route } from "next";
import Link from "next/link";
import type { Listing } from "@/lib/types";
import { GuestFavoriteBadge } from "./badges";
import { CardPhotoArrows, CardPhotoDots, CardPhotoTrack, usePhotoCarousel } from "./card-photos";
import { CardRating } from "./rating-display";

export function PropertyCard({
  listing,
  saved = false,
  onToggleSave,
  href,
  ref,
}: Readonly<{
  listing: Listing;
  saved?: boolean;
  onToggleSave?: () => void;
  /** Where the card goes; the place's page by default. */
  href?: Route;
  /** The card's <article>, e.g. to animate its arrival. */
  ref?: Ref<HTMLElement>;
}>) {
  const { photos } = listing;
  const carousel = usePhotoCarousel(photos.length);
  return (
    <article ref={ref} onPointerEnter={carousel.warmUp} className="group relative flex flex-col gap-2">
      <Link href={href ?? `/rooms/${listing.id}`} className="flex flex-col gap-2">
        {/* Grey until the photo loads, so a new card's photo fills in rather than popping out of nothing. */}
        <div className="relative aspect-square w-full touch-pan-y touch-pinch-zoom overflow-hidden rounded-md bg-surface-strong">
          {photos.length > 0 ? (
            <CardPhotoTrack photos={photos} title={listing.title} carousel={carousel} />
          ) : (
            <div data-testid="photo-placeholder" aria-hidden className="size-full bg-surface-strong" />
          )}
          {listing.isGuestFavorite && (
            <div className="absolute left-3 top-3">
              <GuestFavoriteBadge />
            </div>
          )}
          {photos.length > 1 && <CardPhotoDots photos={photos} index={carousel.index} />}
        </div>
        <div className="flex items-start justify-between">
          <h3 className="text-title-sm text-ink">{listing.title}</h3>
          <CardRating rating={listing.rating} reviewCount={listing.reviewCount} />
        </div>
        <p className="text-body-sm text-muted">{listing.location.city}, {listing.location.country}</p>
        <p className="text-body-sm text-ink">
          <span className="font-semibold">${listing.pricePerNight}</span> night
        </p>
      </Link>
      {photos.length > 1 && <CardPhotoArrows count={photos.length} carousel={carousel} />}
      {onToggleSave && (
        <button
          type="button"
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          onClick={onToggleSave}
          className="absolute right-0 top-0 z-10 flex size-14 items-center justify-center"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden
            fill={saved ? "var(--color-rausch)" : "var(--color-icon-scrim)"}
            stroke="white" strokeWidth="2">
            <path d="M12 21s-7-4.35-9.5-8.5C1 9 2.5 5.5 6 5.5c2 0 3.2 1.2 4 2.3.8-1.1 2-2.3 4-2.3 3.5 0 5 3.5 3.5 7-2.5 4.15-9.5 8.5-9.5 8.5z" />
          </svg>
        </button>
      )}
    </article>
  );
}
