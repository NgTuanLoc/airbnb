import { cx } from "../lib/cx";

// The design's pastels; a person keeps theirs, picked from their id.
const TONES = ["#c3ded0", "#bfe0e2", "#bad5ea", "#f2cfd9", "#f5ddb4", "#cde3b4", "#f0cbb0", "#d9dde9", "#ebcdbb"];

function toneOf(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return TONES[hash % TONES.length];
}

// A person's initials in a pastel circle; decoration beside their name. Its class sets its size and type.
export function Avatar({
  id,
  name,
  className = "size-11 text-small",
}: Readonly<{ id: string; name: string; className?: string }>) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: toneOf(id) }}
      className={cx("grid shrink-0 place-items-center rounded-full font-semibold text-deep", className)}
    >
      {initials || "?"}
    </span>
  );
}
