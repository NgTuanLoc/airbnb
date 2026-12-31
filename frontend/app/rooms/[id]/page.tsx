import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/get-session";
import { getRepositories } from "@/lib/repositories";
import { TopNav, Footer, HostCard, buttonClassName } from "@/components/design-system";
import { MessageHostButton } from "@/components/features/chat/message-host-button";
import { loginPath } from "@/lib/auth/next-path";
import { ListingGallery } from "@/components/features/listing/listing-gallery";
import { ListingOverview } from "@/components/features/listing/listing-overview";
import { ListingActions } from "@/components/features/listing/listing-actions";
import { ListingViewBeacon } from "@/components/features/listing/listing-view-beacon";
import { AmenityList } from "@/components/features/listing/amenity-list";
import { ReviewsSection } from "@/components/features/listing/reviews-grid";
import { ReservationPanel, ReservationProvider } from "@/components/features/reservation/reservation-panel";
import { StayCalendar } from "@/components/features/reservation/stay-calendar";
import { NearbyExperiences, NearbyStays, ThingsToKnow, WhereYoullBe } from "@/components/features/listing/room-sections";
import { guestViewsText } from "@/lib/insights/views";
import { parseReservationQuery, toReservationInitDto, type ReservationInitDto, type ReservationQuery } from "@/lib/reservation/query";
import type { Listing } from "@/lib/types";

type SearchParams = Record<string, string | string[] | undefined>;
const QUERY_KEYS = ["checkIn", "checkOut", "adults", "children"] as const;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function RoomPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}>) {
  const { id } = await params;
  const rawQuery = await searchParams;
  const query: ReservationQuery = {};
  for (const key of QUERY_KEYS) {
    const value = first(rawQuery[key]);
    if (value !== undefined) query[key] = value;
  }
  const repos = getRepositories();
  const listing = await repos.listings.findById(id);
  if (!listing) notFound();

  const city = listing.location.city;
  const [host, reviews, summary, viewer, views, experiences, stays] = await Promise.all([
    repos.hosts.findById(listing.hostId),
    repos.reviews.findByListingId(listing.id),
    repos.reviews.summaryFor(listing.id),
    getSession(),
    repos.listingViews.weekly(listing.id),
    repos.experiences.findAll(),
    repos.listings.findAll({ location: city }),
  ]);
  const nearbyExperiences = experiences.filter((experience) => experience.location.city === city).slice(0, 4);
  const nearbyStays = stays.filter((stay) => stay.id !== listing.id).slice(0, 4);
  const isOwner = viewer?.id === listing.hostId;
  const isUnlisted = listing.status === "unlisted";
  const isReservable = !isOwner && !isUnlisted;
  const initial = toReservationInitDto(parseReservationQuery(query));

  // The host manages the listing; an unlisted place takes no bookings; anyone else can reserve.
  let sidePanel: React.ReactNode;
  if (isOwner) {
    sidePanel = (
      <aside className="flex flex-col gap-3 rounded-md border border-hairline p-6 shadow-airbnb">
        <p className="text-title-md text-ink">This is your listing</p>
        <Link href={`/host/listings/${listing.id}/edit`} className="text-title-sm text-ink underline">Edit listing</Link>
        <Link href="/host/listings" className="text-title-sm text-ink underline">Manage listings</Link>
      </aside>
    );
  } else if (isUnlisted) {
    sidePanel = (
      <aside className="rounded-md border border-hairline p-6 shadow-airbnb">
        <p className="text-title-md text-ink">This place isn&apos;t taking bookings right now</p>
      </aside>
    );
  } else {
    sidePanel = <ReservationPanel />;
  }

  return (
    <div className={`min-h-screen bg-canvas ${isReservable ? "pb-24 md:pb-0" : ""}`}>
      <TopNav active="homes" />
      <main id="main" className="mx-auto max-w-270 px-6 md:px-10 pb-16">
        {!isOwner && <ListingViewBeacon listingId={listing.id} />}
        <ListingOverview listing={listing} viewsNote={guestViewsText(views)} actions={<ListingActions listing={listing} />} />
        <ListingGallery photos={listing.photos} title={listing.title} allPhotosHref={`/rooms/${listing.id}/photos`} />

        {/* A guest's dates are picked in the card or the calendar band, one reservation between them. */}
        <Reservable when={isReservable} listing={listing} initial={initial}>
        <div className="mt-8 grid grid-cols-1 gap-12 md:grid-cols-[1fr_320px] lg:grid-cols-[1.7fr_1fr]">
          <div className="flex flex-col">
            <section className="border-b border-hairline pb-8">
              <h2 className="mb-3 text-display-sm text-ink">About this place</h2>
              <p className="whitespace-pre-line text-body-md text-body">{listing.description}</p>
            </section>

            <AmenityList amenities={listing.amenities} />
            {isReservable && <StayCalendar city={city} />}

            {host && (
              <div className="border-b border-hairline py-8">
                <HostCard host={host} />
                {!isOwner && (viewer ? (
                  <MessageHostButton listingId={listing.id} />
                ) : (
                  <Link href={loginPath(`/rooms/${listing.id}`)} className={`${buttonClassName("secondary")} mt-6`}>
                    Message host
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="md:sticky md:top-24 md:self-start">{sidePanel}</div>
        </div>
        </Reservable>

        {/* Full width: the summary's seven columns need it. */}
        <div className="mt-12 border-t border-hairline pt-12">
          <ReviewsSection rating={listing.rating} reviewCount={listing.reviewCount} isGuestFavorite={listing.isGuestFavorite} reviews={reviews} summary={summary} />
        </div>

        <div className="mt-12">
          <WhereYoullBe listing={listing} />
          <ThingsToKnow listing={listing} />
          <NearbyExperiences city={city} experiences={nearbyExperiences} />
          <NearbyStays city={city} listings={nearbyStays} />
        </div>
      </main>
      <Footer />
    </div>
  );
}

/** The reservation around the page's columns, only when guests can book. */
function Reservable({
  when,
  listing,
  initial,
  children,
}: Readonly<{ when: boolean; listing: Listing; initial: ReservationInitDto; children: React.ReactNode }>) {
  if (!when) return children;
  return (
    <ReservationProvider listingId={listing.id} pricePerNight={listing.pricePerNight} maxGuests={listing.maxGuests}
      minNights={listing.minNights} initial={initial}>
      {children}
    </ReservationProvider>
  );
}
