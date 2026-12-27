import { useId, type ReactNode } from "react";
import { cx } from "../lib/cx";

type PanelProps = Readonly<{
  title?: string;
  actions?: ReactNode;
  // A first load: skeleton rows instead of the content.
  pending?: boolean;
  // A refetch: the old content stays, dimmed.
  refreshing?: boolean;
  className?: string;
  children?: ReactNode;
}>;

export function Panel({ title, actions, pending, refreshing, className, children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={cx("min-w-0 rounded-panel border border-rule bg-paper", className)}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          {title && (
            <h2 id={titleId} className="text-md font-semibold tracking-tight">
              {title}
            </h2>
          )}
          {actions}
        </header>
      )}
      <div aria-busy={pending || refreshing} className={cx("p-5 transition-opacity", refreshing && "opacity-60")}>
        {pending ? <SkeletonRows /> : children}
      </div>
    </section>
  );
}

function SkeletonRows() {
  return (
    <div className="grid gap-3" aria-hidden="true">
      {["w-full", "w-11/12", "w-4/5", "w-2/3"].map((width) => (
        <div key={width} className={cx("h-4 rounded bg-canvas motion-safe:animate-pulse", width)} />
      ))}
    </div>
  );
}
