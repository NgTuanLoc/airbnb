import { cx } from "../lib/cx";

// The console's mark: a pulse line on the site's colour.
export function BrandMark({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cx("shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-pulse" />
      <path
        d="M5 17h5l3-7 5 13 3-6h6"
        fill="none"
        className="stroke-on-pulse"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <BrandMark className="size-7" />
      <span className="text-md font-semibold tracking-tight">Admin</span>
    </div>
  );
}
