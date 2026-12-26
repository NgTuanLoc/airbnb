"use client";

import { PropertyCard, Skeleton } from "@/components/design-system";
import { useWishlistHearts } from "@/components/features/wishlists/wishlist-hearts";
import { roomPath } from "@/lib/search/filters";
import type { Listing } from "@/lib/types";

export interface SearchResultsListProps {
  listings: Listing[];
  isLoading?: boolean;
  location: string;
  /** The search's dates and guests (stayQueryFrom), passed on to each place's page. */
  stayQuery?: string;
}

const gridClass = "grid grid-cols-1 gap-6 md:grid-cols-2";

function placeLabel(location: string): string {
  return location && location.toLowerCase() !== "anywhere" ? location : "your search";
}

function ResultSkeleton() {
  return (
    <div data-testid="result-skeleton" className="flex flex-col gap-2">
      <Skeleton radius="md" className="aspect-square w-full" />
      <Skeleton radius="xs" className="h-4 w-3/4" />
    </div>
  );
}

export function SearchResultsList({ listings, isLoading, location, stayQuery }: Readonly<SearchResultsListProps>) {
  const hearts = useWishlistHearts();
  const place = placeLabel(location);

  if (isLoading) {
    return (
      <div className={gridClass}>
        {Array.from({ length: 6 }).map((_, i) => (
          <ResultSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (listings.length === 0) {
    return <p className="text-body-md text-muted">No stays found for {place}. Try adjusting your filters.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-title-md text-ink">
        {listings.length} stay{listings.length === 1 ? "" : "s"} in {place}
      </h1>
      <div className={gridClass}>
        {listings.map((listing) => (
          <PropertyCard
            key={listing.id}
            listing={listing}
            href={roomPath(listing.id, stayQuery)}
            saved={hearts?.savedIds.has(listing.id) ?? false}
            onToggleSave={hearts ? () => hearts.toggle(listing) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
