"use client";

import { useRef, useState, type TouchEvent } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** How far a finger has to travel sideways to turn to the next photo. */
const SWIPE_PX = 40;

/** A card's photo carousel: which photo is on screen, and the finger dragging it. */
export interface PhotoCarousel {
  index: number;
  /** Whether the next photo may load ahead: once the guest shows interest, not with the page. */
  warm: boolean;
  warmUp: () => void;
  go: (step: number) => void;
  /** How far a finger is dragging the photos sideways, in px. */
  drag: number;
  touch: {
    onTouchStart: (event: TouchEvent) => void;
    onTouchMove: (event: TouchEvent) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
}

export function usePhotoCarousel(count: number): PhotoCarousel {
  const [index, setIndex] = useState(0);
  const [warm, setWarm] = useState(false);
  // Where the finger came down and how far it has gone sideways; the drag state only draws it.
  const gesture = useRef<{ x: number; y: number; dx: number } | null>(null);
  const [drag, setDrag] = useState(0);

  function go(step: number) {
    setWarm(true);
    setIndex((current) => Math.min(Math.max(current + step, 0), count - 1));
  }

  function endTouch(turn: boolean) {
    const dx = gesture.current?.dx ?? 0;
    if (turn && dx <= -SWIPE_PX) go(1);
    else if (turn && dx >= SWIPE_PX) go(-1);
    gesture.current = null;
    setDrag(0);
  }

  return {
    index,
    warm,
    warmUp: () => setWarm(true),
    go,
    drag,
    touch: {
      onTouchStart(event) {
        setWarm(true);
        gesture.current = { x: event.touches[0].clientX, y: event.touches[0].clientY, dx: 0 };
      },
      // The photos follow a sideways finger; an up-and-down one is the page scrolling.
      onTouchMove(event) {
        const start = gesture.current;
        if (!start) return;
        const dx = event.touches[0].clientX - start.x;
        const dy = event.touches[0].clientY - start.y;
        if (Math.abs(dx) <= Math.abs(dy)) return;
        gesture.current = { ...start, dx };
        setDrag(dx);
      },
      onTouchEnd: () => endTouch(true),
      onTouchCancel: () => endTouch(false),
    },
  };
}

/** The photos side by side, slid to the one on screen (and along with a dragging finger). */
export function CardPhotoTrack({ photos, title, carousel }: Readonly<{ photos: string[]; title: string; carousel: PhotoCarousel }>) {
  const offset = `${-carousel.index * 100}%`;
  return (
    <div
      data-testid="photo-track"
      {...carousel.touch}
      className={cn("flex size-full", carousel.drag === 0 && "transition-transform duration-300 ease-out")}
      style={{ transform: carousel.drag === 0 ? `translateX(${offset})` : `translateX(calc(${offset} + ${carousel.drag}px))` }}
    >
      {photos.map((src, i) => (
        <div key={src + i} className="relative size-full shrink-0 overflow-hidden bg-surface-strong">
          {/* The cover, the ones seen, and one ahead: sweeping a pointer over a grid loads a photo a card, not every photo. */}
          {(i === 0 || (carousel.warm && i <= carousel.index + 1)) && (
            <Image
              src={src}
              alt={i === 0 ? title : ""}
              fill
              sizes="(max-width: 744px) 100vw, 25vw"
              loading={i === 0 ? undefined : "eager"}
              className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function CardPhotoDots({ photos, index }: Readonly<{ photos: string[]; index: number }>) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
      {photos.map((src, i) => (
        <span
          key={src + i}
          data-testid="photo-dot"
          className={cn("size-1.5 rounded-full bg-on-primary transition-opacity", i === index ? "opacity-100" : "opacity-60")}
        />
      ))}
    </div>
  );
}

const arrowClass =
  "pointer-events-auto flex size-8 items-center justify-center rounded-full bg-canvas/90 text-ink shadow-airbnb opacity-0 transition-opacity hover:bg-canvas group-hover:opacity-100";

/** Over the photo, shown on hover. For a mouse only: a phone swipes, and a keyboard opens the place, where every photo is. */
export function CardPhotoArrows({ count, carousel }: Readonly<{ count: number; carousel: PhotoCarousel }>) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 hidden aspect-square items-center justify-between px-3 pointer-fine:flex">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Previous photo"
        onClick={() => carousel.go(-1)}
        className={cn(arrowClass, carousel.index === 0 && "invisible")}
      >
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Next photo"
        onClick={() => carousel.go(1)}
        className={cn(arrowClass, carousel.index === count - 1 && "invisible")}
      >
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </div>
  );
}
