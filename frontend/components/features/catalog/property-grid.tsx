"use client";

import { PropertyCard, Skeleton } from "@/components/design-system";
import { useWishlistHearts } from "@/components/features/wishlists/wishlist-hearts";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PropertyGridProps {
  listings: Listing[];
  isLoading?: boolean;
  /** More places are on their way: a row of placeholders follows the cards. */
  isLoadingMore?: boolean;
  /** The grid grows a page of this many at a time: each later page's cards rise into place as it arrives. */
  pageSize?: number;
}

const gridClass = "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4";
// The loading row is one row of the grid: a placeholder on phones, two on tablets, four on desktops.
const LOADING_ROW = ["", "hidden md:flex", "hidden lg:flex", "hidden lg:flex"];

// A rising card waits this long for each card before it in its page, up to the eighth.
const RISE_STAGGER_MS = 60;
const RISE_STAGGERED = 8;

// The class goes on from the ref, once per card, not through className: a page kept for Back (React's <Activity>)
// shows again by lifting display:none, which would play a className's animation over again.
const risen = new WeakSet<HTMLElement>();

function riseIn(card: HTMLElement | null, order: number) {
  if (!card || risen.has(card)) return;
  risen.add(card);
  card.style.animationDelay = `${Math.min(order, RISE_STAGGERED) * RISE_STAGGER_MS}ms`;
  card.classList.add("rise-in");
  card.addEventListener("animationend", () => card.classList.remove("rise-in"), { once: true });
}

function PropertySkeleton({ className }: Readonly<{ className?: string }>) {
  return (
    <div data-testid="property-skeleton" className={cn("flex flex-col gap-2", className)}>
      <Skeleton radius="md" className="aspect-square w-full" />
      <Skeleton radius="xs" className="h-4 w-3/4" />
      <Skeleton radius="xs" className="h-4 w-1/2" />
    </div>
  );
}

export function PropertyGrid({ listings, isLoading, isLoadingMore, pageSize }: Readonly<PropertyGridProps>) {
  const hearts = useWishlistHearts();

  if (isLoading) {
    return (
      <div className={gridClass}>
        {Array.from({ length: 8 }).map((_, i) => (
          <PropertySkeleton key={i} />
        ))}
      </div>
    );
  }

  if (listings.length === 0) {
    return <p className="text-body-md text-muted">No places match this category yet.</p>;
  }

  return (
    <div className={gridClass}>
      {listings.map((listing, index) => (
        <PropertyCard
          key={listing.id}
          ref={pageSize !== undefined && index >= pageSize ? (card) => riseIn(card, index % pageSize) : undefined}
          listing={listing}
          saved={hearts?.savedIds.has(listing.id) ?? false}
          onToggleSave={hearts ? () => hearts.toggle(listing) : undefined}
        />
      ))}
      {isLoadingMore && LOADING_ROW.map((visibility, i) => <PropertySkeleton key={i} className={visibility} />)}
    </div>
  );
}
