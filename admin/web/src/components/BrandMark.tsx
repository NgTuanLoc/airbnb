import { cx } from "../lib/cx";

// The console's mark: the site's red house with its window lit.
export function BrandMark({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 30 30" aria-hidden="true" className={cx("shrink-0", className)}>
      <path d="M3 13.5 15 3l12 10.5V25a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 3 25z" className="fill-brand" />
      <rect x="10" y="13" width="10" height="9.5" rx="1.5" className="fill-lamp" />
      <path d="M15 13v9.5M10 17.7h10" className="stroke-brand" strokeWidth="1.6" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="flex items-center gap-2.5 text-wordmark font-bold">
      <BrandMark className="size-[30px]" />
      Admin
    </span>
  );
}
