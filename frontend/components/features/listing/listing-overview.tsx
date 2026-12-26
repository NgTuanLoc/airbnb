import type { ReactNode } from "react";
import type { Listing } from "@/lib/types";
import { Users, DoorOpen, Bed, Bath, Eye } from "lucide-react";

export interface ListingOverviewProps {
  listing: Listing;
  /** How often the listing was viewed lately, e.g. "48 views in the past week". */
  viewsNote?: string | null;
  /** Shown at the title's right (Share and Save). */
  actions?: ReactNode;
}

export function ListingOverview({ listing, viewsNote, actions }: Readonly<ListingOverviewProps>) {
  const stats = [
    { icon: Users, label: `${listing.maxGuests} guests` },
    { icon: DoorOpen, label: `${listing.bedrooms} bedroom${listing.bedrooms === 1 ? "" : "s"}` },
    { icon: Bed, label: `${listing.beds} bed${listing.beds === 1 ? "" : "s"}` },
    { icon: Bath, label: `${listing.baths} bath${listing.baths === 1 ? "" : "s"}` },
  ];
  const reviews = `${listing.reviewCount} review${listing.reviewCount === 1 ? "" : "s"}`;

  return (
    <header className="flex flex-col gap-2 py-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-display-xl text-ink">{listing.title}</h1>
        {actions}
      </div>
      <p className="text-body-md text-ink">{listing.propertyType}</p>
      <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <li key={stat.label} className="flex items-center gap-2 text-body-md text-ink">
              <Icon aria-hidden className="size-5" />
              {stat.label}
            </li>
          );
        })}
      </ul>
      <p className="text-body-sm text-ink">
        <span aria-hidden>★ </span>
        {listing.reviewCount === 0 ? "New" : `${listing.rating.toFixed(2)} · ${reviews}`} ·{" "}
        <span className="text-muted">{listing.location.city}, {listing.location.country}</span>
      </p>
      {viewsNote && (
        <p className="flex items-center gap-2 text-body-sm text-ink">
          <Eye aria-hidden className="size-4" />
          {viewsNote}
        </p>
      )}
    </header>
  );
}
