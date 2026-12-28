import { useId, type ReactNode } from "react";
import { cx } from "../lib/cx";

type PanelProps = Readonly<{
  title?: string;
  // On the heading's right: a link to more.
  actions?: ReactNode;
  // A first load: skeleton rows instead of the content.
  pending?: boolean;
  // A refetch: the old content stays, dimmed.
  refreshing?: boolean;
  // Plain: a section of the page under its heading. Soft: a side panel, tinted with round corners.
  tone?: "plain" | "soft";
  className?: string;
  children?: ReactNode;
}>;

export function Panel({ title, actions, pending, refreshing, tone = "plain", className, children }: PanelProps) {
  const titleId = useId();
  const soft = tone === "soft";
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={cx("min-w-0", soft && "rounded-panel bg-panel p-7", className)}
    >
      {(title || actions) && (
        <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
          {title && (
            <h2 id={titleId} className={cx("font-semibold", soft ? "text-subheading" : "text-heading")}>
              {title}
            </h2>
          )}
          {actions}
        </header>
      )}
      <div aria-busy={pending || refreshing} className={cx("transition-opacity", refreshing && "opacity-60")}>
        {pending ? <SkeletonRows /> : children}
      </div>
    </section>
  );
}

// A link at a section heading's end: "View all activity".
export const sectionLinkClass = "inline-flex min-h-11 items-center font-semibold";

function SkeletonRows() {
  return (
    <div className="grid gap-4 py-2" aria-hidden="true">
      {["w-full", "w-11/12", "w-4/5", "w-2/3"].map((width) => (
        <div key={width} className={cx("h-4 rounded-full bg-soft motion-safe:animate-pulse", width)} />
      ))}
    </div>
  );
}
