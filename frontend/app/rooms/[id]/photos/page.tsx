import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getRepositories } from "@/lib/repositories";
import { PhotoTour } from "@/components/features/listing/photo-tour";

export default async function PhotoTourPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  const listing = await getRepositories().listings.findById(id);
  if (!listing) notFound();

  return (
    <main id="main" className="mx-auto min-h-screen max-w-270 bg-canvas px-6 pb-16 md:px-10">
      <div className="sticky top-0 z-10 -mx-6 bg-canvas px-6 py-4 md:-mx-10 md:px-10">
        <Link
          href={`/rooms/${listing.id}`}
          aria-label="Back to listing"
          className="flex size-9 items-center justify-center rounded-full hover:bg-surface-soft"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
      </div>
      <h1 className="mb-6 text-display-md text-ink">{listing.title}</h1>
      <PhotoTour title={listing.title} photos={listing.photos} photoRooms={listing.photoRooms} />
    </main>
  );
}
