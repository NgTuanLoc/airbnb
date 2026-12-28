import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";

type PageHeaderProps = Readonly<{
  title: string;
  // What the page is for, or what this thing is, in a line.
  purpose?: ReactNode;
  // A detail page's way back to its list.
  back?: Readonly<{ to: "/rooms" | "/bookings" | "/accounts"; label: string }>;
  // Filters or a link, on the right.
  filters?: ReactNode;
}>;

export function PageHeader({ title, purpose, back, filters }: PageHeaderProps) {
  return (
    <header className={cx("flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-6", back ? "pt-3" : "pt-7")}>
      <div className="min-w-0">
        {back && (
          <Link
            to={back.to}
            className="inline-flex min-h-11 items-center gap-1.5 font-medium text-muted no-underline hover:text-ink"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {back.label}
          </Link>
        )}
        <h1 className="text-display font-semibold">{title}</h1>
        {purpose && <p className="mt-2 text-lead text-muted">{purpose}</p>}
      </div>
      {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
    </header>
  );
}
