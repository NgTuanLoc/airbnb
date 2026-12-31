import { useId } from "react";
import { CircleCheck, KeyRound, MapPin, MessageSquare, SprayCan, Tag, type LucideIcon } from "lucide-react";
import { REVIEW_CATEGORIES } from "@/lib/reviews/schemas";
import type { ReviewSummary } from "@/lib/types";

const CATEGORY_ICONS: Record<(typeof REVIEW_CATEGORIES)[number]["key"], LucideIcon> = {
  cleanliness: SprayCan,
  accuracy: CircleCheck,
  checkIn: KeyRound,
  communication: MessageSquare,
  location: MapPin,
  value: Tag,
};

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** A subject's reviews added up, as on Airbnb: the stars 5 down to 1, the six categories (stays only), what guests mention. */
export function ReviewsSummary({ summary }: Readonly<{ summary: ReviewSummary }>) {
  const overallId = useId();
  const mentionsId = useId();
  const { count, distribution, categories, mentions } = summary;
  return (
    <div className="mb-10 flex flex-col gap-8">
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="lg:w-52 lg:shrink-0 lg:pr-6">
          <p id={overallId} className="text-caption text-ink">
            Overall rating
          </p>
          <ul aria-labelledby={overallId} className="mt-2 flex flex-col gap-0.5">
            {distribution.map(({ stars, count: given }) => (
              <li key={stars} className="flex items-center gap-2 text-caption-sm text-ink">
                <span className="w-2">{stars}</span>
                <span className="sr-only">
                  {" "}
                  {plural(stars, "star", "stars")}: {given} of {count} reviews
                </span>
                <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-surface-strong">
                  <span
                    className="block h-full rounded-full bg-ink"
                    style={{ width: `${count === 0 ? 0 : (given / count) * 100}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
        {categories && (
          <ul aria-label="Ratings by category" className="grid flex-1 grid-cols-2 gap-y-6 lg:grid-cols-3">
            {REVIEW_CATEGORIES.map(({ key, label }) => {
              const Icon = CATEGORY_ICONS[key];
              return (
                <li key={key} className="flex min-w-0 flex-col gap-1 border-l border-hairline pl-3 pr-1 md:justify-between md:gap-6">
                  <span className="flex flex-col gap-1">
                    <span className="hyphens-auto wrap-break-word text-caption text-ink">{label}</span>
                    <span className="text-title-md text-ink">{categories[key].toFixed(1)}</span>
                  </span>
                  <Icon aria-hidden className="size-8 text-ink" strokeWidth={1.25} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {mentions.length > 0 && (
        <div className="flex flex-col gap-3">
          <p id={mentionsId} className="text-title-md text-ink">
            Guests mention
          </p>
          <ul aria-labelledby={mentionsId} className="flex flex-wrap gap-2">
            {mentions.map(({ topic, count: reviews }) => (
              <li key={topic} className="rounded-full border border-hairline px-4 py-2 text-body-sm text-ink">
                {topic}{" "}
                <span className="text-muted">
                  {reviews}
                  <span className="sr-only"> {plural(reviews, "review", "reviews")}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
