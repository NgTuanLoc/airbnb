import Image from "next/image";
import { RatingDisplay, buttonClassName } from "@/components/design-system";
import type { Review } from "@/lib/types";
import { cn } from "@/lib/utils";

const REVIEWS_AT_FIRST = 6;
const gridClass = "grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2";

function ReviewCard({ review }: Readonly<{ review: Review }>) {
  return (
    <article className="flex flex-col gap-2">
      <header className="flex items-center gap-3">
        <span className="relative h-10 w-10 overflow-hidden rounded-full bg-surface-strong">
          <Image src={review.authorAvatar} alt={review.authorName} fill sizes="40px" className="object-cover" />
        </span>
        <span className="flex flex-col">
          <span className="text-title-sm text-ink">{review.authorName}</span>
          <span className="text-body-sm text-muted">
            <span className="sr-only">Rated {review.rating} out of 5</span>
            <span aria-hidden className="text-ink">{"★".repeat(review.rating)}</span>
            <span aria-hidden className="text-border-strong">{"★".repeat(5 - review.rating)}</span>
            {" · "}
            <span>{review.date}</span>
          </span>
        </span>
      </header>
      <p className="text-body-md text-body">{review.body}</p>
    </article>
  );
}

export function ReviewsGrid({ reviews }: Readonly<{ reviews: Review[] }>) {
  const rest = reviews.slice(REVIEWS_AT_FIRST);
  return (
    <>
      <div className={gridClass}>
        {reviews.slice(0, REVIEWS_AT_FIRST).map((review) => <ReviewCard key={review.id} review={review} />)}
      </div>
      {rest.length > 0 && (
        <details className="group mt-8">
          <summary className={cn(buttonClassName("secondary"), "cursor-pointer [&::-webkit-details-marker]:hidden")}>
            <span className="group-open:hidden">Show all {reviews.length} reviews</span>
            <span className="hidden group-open:inline">Show fewer reviews</span>
          </summary>
          <div className={cn(gridClass, "mt-8")}>
            {rest.map((review) => <ReviewCard key={review.id} review={review} />)}
          </div>
        </details>
      )}
    </>
  );
}

export interface ReviewsSectionProps {
  rating: number;
  reviewCount: number;
  isGuestFavorite?: boolean;
  reviews: Review[];
}

/** The reviews of a place, an experience or a service: the rating, how many there are, and what they say. */
export function ReviewsSection({ rating, reviewCount, isGuestFavorite = false, reviews }: Readonly<ReviewsSectionProps>) {
  return (
    <section className="pt-8">
      {reviewCount === 0 ? (
        <p className="text-center text-title-md text-ink">New · No reviews yet</p>
      ) : (
        <>
          <RatingDisplay value={rating} />
          <p className="mb-6 mt-2 text-center text-body-sm text-muted">
            {isGuestFavorite ? "Guest favorite · " : ""}{reviewCount} review{reviewCount === 1 ? "" : "s"}
          </p>
          <ReviewsGrid reviews={reviews} />
        </>
      )}
    </section>
  );
}
