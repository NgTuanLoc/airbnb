import { ChevronLeft, ChevronRight } from "lucide-react";

type PagerProps = Readonly<{
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
}>;

const button =
  "inline-flex items-center gap-1 rounded-md border border-rule px-2.5 py-1 text-sm hover:bg-canvas disabled:text-slate disabled:hover:bg-transparent";

// Where this page is in the list ("51–100 of 120"), and the pages either side when there are more. Nothing for an empty
// list.
export function Pager({ page, limit, total, onPage }: PagerProps) {
  if (total === 0) return null;
  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-4 text-sm text-slate">
      <p className="tabular-nums">
        {first}–{last} of {total}
      </p>
      {total > limit && (
        <div className="flex gap-2 text-ink">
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
