import { notFound } from "next/navigation";
import { getRepositories } from "@/lib/repositories";
import { TopNav, Footer } from "@/components/design-system";
import { ListingGallery } from "@/components/features/listing/listing-gallery";
import { ReviewsSection } from "@/components/features/listing/reviews-grid";

export default async function ServiceDetailPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  const repos = getRepositories();
  const service = await repos.services.findById(id);
  if (!service) notFound();
  const reviews = await repos.reviews.findByListingId(service.id);

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav active="services" />
      <main id="main" className="mx-auto max-w-270 px-6 md:px-10 pb-16">
        <header className="py-6">
          <h1 className="text-display-sm text-ink">{service.title}</h1>
          <p className="mt-1 text-body-md text-muted">
            {service.provider} · {service.serviceCategory} · {service.city}
          </p>
        </header>

        <ListingGallery photos={service.photos} title={service.title} />

        <div className="mt-8 grid grid-cols-1 gap-12 md:grid-cols-[1fr_320px] lg:grid-cols-[1.7fr_1fr]">
          <div className="flex flex-col">
            <section className="border-b border-hairline pb-8">
              <h2 className="mb-3 text-display-sm text-ink">About this service</h2>
              <p className="whitespace-pre-line text-body-md text-body">{service.description}</p>
            </section>
            <ReviewsSection rating={service.rating} reviewCount={service.reviewCount} reviews={reviews} />
          </div>

          <div className="md:sticky md:top-24 md:self-start">
            <div className="rounded-lg border border-hairline p-6 shadow-airbnb">
              <p className="text-title-md text-ink">From ${service.price}</p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
