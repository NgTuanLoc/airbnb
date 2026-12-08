import { notFound } from "next/navigation";
import { getRepositories } from "@/lib/repositories";
import { TopNav, Footer, RatingDisplay, HostCard } from "@/components/design-system";
import { ListingGallery } from "@/components/features/listing/listing-gallery";
import { ReviewsGrid } from "@/components/features/listing/reviews-grid";

export default async function ExperienceDetailPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  const repos = getRepositories();
  const experience = await repos.experiences.findById(id);
  if (!experience) notFound();

  const [host, reviews] = await Promise.all([
    repos.hosts.findById(experience.hostId),
    repos.reviews.findByListingId(experience.id),
  ]);

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav active="experiences" />
      <main id="main" className="mx-auto max-w-270 px-6 md:px-10 pb-16">
        <header className="py-6">
          <h1 className="text-display-sm text-ink">{experience.title}</h1>
          <p className="mt-1 text-body-md text-muted">
            {experience.location.city}, {experience.location.country} · {experience.durationHours} hours
          </p>
        </header>

        <ListingGallery photos={experience.photos} title={experience.title} />

        <div className="mt-8 grid grid-cols-1 gap-12 md:grid-cols-[1fr_320px] lg:grid-cols-[1.7fr_1fr]">
          <div className="flex flex-col">
            <section className="border-b border-hairline pb-8">
              <h2 className="mb-3 text-display-sm text-ink">About this experience</h2>
              <p className="text-body-md text-body">{experience.description}</p>
            </section>

            {host && (
              <div className="border-b border-hairline py-8">
                <HostCard host={host} />
              </div>
            )}

            <section className="pt-8">
              <RatingDisplay value={experience.rating} />
              <p className="mb-6 mt-2 text-center text-body-sm text-muted">
                {experience.reviewCount} reviews
              </p>
              <ReviewsGrid reviews={reviews} />
            </section>
          </div>

          <div className="md:sticky md:top-24 md:self-start">
            <div className="rounded-lg border border-hairline p-6 shadow-airbnb">
              <p className="text-title-md text-ink">${experience.pricePerPerson} <span className="text-body-sm text-muted">per person</span></p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
