import { useId } from "react";
import { cx } from "../lib/cx";

export type Kpi = Readonly<{
  label: string;
  value: string;
  // How it compares, in words: "20% more than the 30 days before".
  note?: string;
  tone?: "better" | "worse";
}>;

const TONES = { better: "text-positive", worse: "text-danger" } as const;

// A period's figures in a row, without cards: each a figure named by its label, its value large, and how it compares
// beneath, teal when that's better and red when worse (the words say which). Without a label, the section around it
// names it.
export function Kpis({
  label,
  items,
  refreshing,
}: Readonly<{ label?: string; items: readonly Kpi[]; refreshing?: boolean }>) {
  const Tag = label ? "section" : "div";
  return (
    <Tag
      aria-label={label}
      aria-busy={refreshing}
      className={cx(
        "grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-x-8 gap-y-7 transition-opacity",
        refreshing && "opacity-60",
      )}
    >
      {items.map((item) => (
        <KpiFigure key={item.label} item={item} />
      ))}
    </Tag>
  );
}

function KpiFigure({ item }: Readonly<{ item: Kpi }>) {
  const labelId = useId();
  return (
    <figure aria-labelledby={labelId} className="min-w-0">
      <figcaption id={labelId} className="text-muted">
        {item.label}
      </figcaption>
      <p className="text-figure font-semibold">{item.value}</p>
      {item.note && (
        <p className={cx("text-small font-medium", item.tone ? TONES[item.tone] : "text-muted")}>{item.note}</p>
      )}
    </figure>
  );
}
