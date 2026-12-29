import { ChevronLeft, ChevronRight } from "lucide-react";

type PagerProps = Readonly<{
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
}>;

const button =
  "press inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line px-5 font-semibold disabled:cursor-default disabled:text-faint disabled:hover:filter-none";

// Where this page is in the list ("51–100 of 120"), and the pages either side when there are more. Nothing for an empty
// list.
export function Pager({ page, limit, total, onPage }: PagerProps) {
  if (total === 0) return null;
  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);
  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-4">
      <p className="text-muted">
        {first}–{last} of {total}
      </p>
      {total > limit && (
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={button}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </button>
          <button type="button" disabled={last >= total} onClick={() => onPage(page + 1)} className={button}>
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </nav>
  );
}
