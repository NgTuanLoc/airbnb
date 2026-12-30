"use client";

import { useState } from "react";
import Image from "next/image";
import { photoTour } from "@/lib/listing/photo-tour";
import { PhotoLightbox } from "./photo-lightbox";

const anchor = (room: string) => room.toLowerCase().replaceAll(" ", "-");

/** A listing's photos room by room: tiles to jump to a room, then each room's photos, which open the viewer. */
export function PhotoTour({
  title,
  photos,
  photoRooms,
}: Readonly<{ title: string; photos: string[]; photoRooms: string[] }>) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  const sections = photoTour(photos, photoRooms);
  return (
    <>
      {sections.length > 1 && (
        <nav aria-label="Rooms" className="mb-10 flex gap-4 overflow-x-auto pb-2">
          {sections.map(({ room, photos: inRoom }) => (
            <a key={room} href={`#${anchor(room)}`} className="flex w-32 shrink-0 flex-col gap-2 text-body-sm text-ink">
              <span className="relative aspect-4/3 overflow-hidden rounded-sm">
                <Image src={inRoom[0].url} alt="" fill sizes="128px" className="object-cover" />
              </span>
              {room}
            </a>
          ))}
        </nav>
      )}
      <div className="flex flex-col gap-12">
        {sections.map(({ room, photos: inRoom }) => (
          <section
            key={room}
            id={anchor(room)}
            aria-labelledby={`${anchor(room)}-heading`}
            className="grid scroll-mt-24 gap-4 md:grid-cols-[200px_1fr]"
          >
            <h2 id={`${anchor(room)}-heading`} className="text-display-sm text-ink">
              {room}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {inRoom.map(({ url, index }, i) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`Open ${room} photo ${i + 1}`}
                  onClick={() => setOpenAt(index)}
                  className={`relative aspect-4/3 overflow-hidden rounded-sm ${i % 3 === 0 ? "col-span-2" : ""}`}
                >
                  <Image
                    src={url}
                    alt={`${title} — ${room}`}
                    fill
                    sizes="(max-width: 744px) 100vw, 50vw"
                    className="object-cover transition-opacity hover:opacity-90"
                  />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {openAt !== null && (
        <PhotoLightbox photos={photos} title={title} startIndex={openAt} onClose={() => setOpenAt(null)} />
      )}
    </>
  );
}
