import Image from "next/image";
import type { Service } from "@/lib/types";
import { CardRating } from "./rating-display";

export function ServiceCard({ service }: Readonly<{ service: Service }>) {
  return (
    <article className="group flex flex-col gap-2">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-md">
        <Image
          src={service.photos[0]}
          alt={service.title}
          fill
          sizes="(max-width: 744px) 100vw, 25vw"
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
        />
      </div>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-title-md text-ink">{service.title}</h3>
        <CardRating rating={service.rating} reviewCount={service.reviewCount} />
      </div>
      <p className="text-body-sm text-muted">{service.provider} · {service.city}</p>
      <p className="text-body-sm text-ink">From ${service.price}</p>
    </article>
  );
}
