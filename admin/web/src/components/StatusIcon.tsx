import type { ReactNode } from "react";

// The design's status marks, 18 px: a ring, a triangle or a window, filled or outlined, with a mark over it.
const RING = "M9 1.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z";
const TRIANGLE = "M9 2 16.8 15.5H1.2z";
const WINDOW = "M5 2h8a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 13 16H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 2z";
const ALERT = "M9 7v3.6M9 13v.1";

// ok: done or fine; wait: still to come; warn: needs a look; bad: went wrong; lit: someone is staying; gone: left;
// off: called off.
export type StatusKind = "ok" | "wait" | "warn" | "bad" | "lit" | "gone" | "off";

const KINDS: Record<StatusKind, { shape: string; shapeClass: string; mark: string; markClass: string }> = {
  ok: { shape: RING, shapeClass: "fill-teal stroke-teal", mark: "m5.8 9.2 2.2 2.2 4.3-4.6", markClass: "stroke-paper" },
  wait: { shape: RING, shapeClass: "fill-none stroke-teal", mark: "M9 5.3V9l2.4 1.7", markClass: "stroke-teal" },
  warn: { shape: TRIANGLE, shapeClass: "fill-amber stroke-amber", mark: ALERT, markClass: "stroke-ink" },
  bad: { shape: TRIANGLE, shapeClass: "fill-brand stroke-brand", mark: ALERT, markClass: "stroke-paper" },
  lit: { shape: WINDOW, shapeClass: "fill-lamp stroke-amber", mark: "M9 2v14M3.5 9h11", markClass: "stroke-amber" },
  gone: {
    shape: RING,
    shapeClass: "fill-none stroke-faint",
    mark: "M6 9h6M9.8 6.8 12 9l-2.2 2.2",
    markClass: "stroke-faint",
  },
  off: {
    shape: RING,
    shapeClass: "fill-none stroke-faint",
    mark: "m6.6 6.6 4.8 4.8M11.4 6.6l-4.8 4.8",
    markClass: "stroke-faint",
  },
};

export function StatusIcon({ kind }: Readonly<{ kind: StatusKind }>) {
  const { shape, shapeClass, mark, markClass } = KINDS[kind];
  return (
    <svg
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="size-[18px] shrink-0"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      <path d={shape} className={shapeClass} />
      <path d={mark} fill="none" className={markClass} />
    </svg>
  );
}

// A mark and its words: the words say it, the mark only shows it.
export function Status({ kind, children }: Readonly<{ kind: StatusKind; children: ReactNode }>) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <StatusIcon kind={kind} />
      {children}
    </span>
  );
}
