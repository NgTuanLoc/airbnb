import Image from "next/image";
import type { Experience } from "@/lib/types";
import { NewBadge } from "./badges";
import { CardRating } from "./rating-display";

export function ExperienceCard({ experience }: Readonly<{ experience: Experience }>) {
  return (
    <article className="group flex flex-col gap-2">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-md">
        <Image
          src={experience.photos[0]}
          alt={experience.title}
          fill
          sizes="(max-width: 744px) 100vw, 25vw"
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
        />
        {experience.isNew && (
          <div className="absolute left-3 top-3">
            <NewBadge />
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-title-md text-ink">{experience.title}</h3>
        <CardRating rating={experience.rating} reviewCount={experience.reviewCount} />
      </div>
      <p className="text-body-sm text-muted">
        {experience.location.city}, {experience.location.country} · {experience.durationHours} hours
      </p>
      <p className="text-body-sm text-muted">From ${experience.pricePerPerson} / person</p>
    </article>
  );
}
