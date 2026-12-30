import Link from "next/link";
import { CalendarX2, KeyRound, ShieldCheck, type LucideIcon } from "lucide-react";
import { ExperienceGrid } from "@/components/features/catalog/experience-grid";
import { PropertyGrid } from "@/components/features/catalog/property-grid";
import { houseRules, safetyNotes } from "@/lib/listing/stay-rules";
import type { Experience, Listing } from "@/lib/types";
import { RoomMap } from "./room-map";

// The room page's full-width bands below the reservation column, as on Airbnb's own listing pages.

const sectionClass = "border-t border-hairline py-12";
const headingClass = "mb-6 text-display-sm text-ink";

function Band({ id, title, children }: Readonly<{ id: string; title: string; children: React.ReactNode }>) {
  return (
    <section aria-labelledby={id} className={sectionClass}>
      <h2 id={id} className={headingClass}>{title}</h2>
      {children}
    </section>
  );
}

export function WhereYoullBe({ listing }: Readonly<{ listing: Listing }>) {
  const place = `${listing.location.city}, ${listing.location.country}`;
  return (
    <Band id="where-youll-be" title="Where you’ll be">
      <p className="mb-6 text-title-sm text-ink">{place}</p>
      <div className="h-80 overflow-hidden rounded-md md:h-120">
        <RoomMap latitude={listing.location.lat} longitude={listing.location.lng} label={`${listing.title}, in ${place}`} />
      </div>
      {listing.neighborhood && <p className="mt-6 max-w-2xl text-body-md text-body">{listing.neighborhood}</p>}
    </Band>
  );
}

function Topic({ id, icon: Icon, title, children }: Readonly<{ id: string; icon: LucideIcon; title: string; children: React.ReactNode }>) {
  return (
    <div className="flex gap-4">
      <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-ink" />
      <div>
        <h3 id={id} className="mb-2 text-title-md text-ink">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Lines({ labelledBy, lines }: Readonly<{ labelledBy: string; lines: string[] }>) {
  return (
    <ul aria-labelledby={labelledBy} className="flex flex-col gap-1 text-body-md text-body">
      {lines.map((line) => <li key={line}>{line}</li>)}
    </ul>
  );
}

/** The house rules and safety devices the host gives, and free cancellation until the trip starts. */
export function ThingsToKnow({ listing }: Readonly<{ listing: Listing }>) {
  return (
    <Band id="things-to-know" title="Things to know">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        <Topic id="house-rules" icon={KeyRound} title="House rules">
          <Lines labelledBy="house-rules" lines={houseRules(listing)} />
        </Topic>
        <Topic id="safety" icon={ShieldCheck} title="Safety & property">
          <Lines labelledBy="safety" lines={safetyNotes(listing.amenities)} />
        </Topic>
        <Topic id="cancellation" icon={CalendarX2} title="Cancellation policy">
          <p className="text-body-md text-body">Cancel before your trip starts and you won’t be charged.</p>
        </Topic>
      </div>
    </Band>
  );
}

export function NearbyExperiences({ city, experiences }: Readonly<{ city: string; experiences: Experience[] }>) {
  if (experiences.length === 0) return null;
  return (
    <Band id="things-to-do" title={`Things to do in ${city}`}>
      <ExperienceGrid experiences={experiences} />
      <Link href="/experiences" className="mt-6 inline-block text-title-sm text-ink underline">
        Show all experiences
      </Link>
    </Band>
  );
}

export function NearbyStays({ city, listings }: Readonly<{ city: string; listings: Listing[] }>) {
  if (listings.length === 0) return null;
  return (
    <Band id="more-places" title={`More places to stay in ${city}`}>
      <PropertyGrid listings={listings} />
    </Band>
  );
}
