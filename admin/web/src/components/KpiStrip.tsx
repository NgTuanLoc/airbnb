import { ArrowDown, ArrowUp } from "lucide-react";
import { useId } from "react";
import { cx } from "../lib/cx";
import type { Change } from "../lib/format";
import { Sparkline } from "./Sparkline";

export type KpiItem = Readonly<{
  label: string;
  value: string;
  change?: Change;
  series?: readonly number[];
  // The page's one 48 px figure.
  hero?: boolean;
}>;

type KpiStripProps = Readonly<{
  items: readonly KpiItem[];
  // What the changes compare against: "prior 30 days".
  versus: string;
  refreshing?: boolean;
}>;

// The period's figures in one panel split by hairlines (the gaps show the rule colour behind the tiles). Tiles share
// each row and wrap when there's no room; the hero takes a row of its own, its trend beside it, until the widest
// screens. The first tile names what the changes compare against; the others say it to screen readers only.
export function KpiStrip({ items, versus, refreshing }: KpiStripProps) {
  return (
    <section
      aria-label="Totals"
      aria-busy={refreshing}
      className={cx(
        "flex flex-wrap gap-px overflow-hidden rounded-panel border border-rule bg-rule transition-opacity",
        refreshing && "opacity-60",
      )}
    >
      {items.map((item, i) => (
        <Tile key={item.label} item={item} versus={versus} showsVersus={i === 0} />
      ))}
    </section>
  );
}

type TileProps = Readonly<{ item: KpiItem; versus: string; showsVersus: boolean }>;

// A figure captioned by its label.
function Tile({ item, versus, showsVersus }: TileProps) {
  const labelId = useId();
  return (
    <figure
      aria-labelledby={labelId}
      className={cx(
        "min-w-36 grow basis-0 bg-paper px-5 py-4",
        item.hero && "basis-full 2xl:min-w-56 2xl:basis-0 2xl:grow-[1.6]",
      )}
    >
      <figcaption id={labelId} className="text-sm text-slate">
        {item.label}
      </figcaption>
      <div className={cx(item.hero && "flex flex-wrap items-end justify-between gap-x-10 gap-y-3")}>
        <div>
          <p className={cx("mt-1 font-semibold tracking-tight", item.hero ? "text-display" : "text-xl")}>{item.value}</p>
          <p className="mt-1.5 min-h-[1.125rem] text-sm">
            {item.change && <ChangeLine change={item.change} versus={versus} showsVersus={showsVersus} />}
          </p>
        </div>
        {item.series && (
          <Sparkline values={item.series} className={item.hero ? "h-14 w-full max-w-md" : "mt-3 h-8 w-full"} />
        )}
      </div>
    </figure>
  );
}

// The arrow alone wears green or red (as text both fall under 4.5:1 on paper); its word is for screen readers.
function ChangeLine({ change, versus, showsVersus }: Readonly<{ change: Change; versus: string; showsVersus: boolean }>) {
  return (
    <>
      {change.direction === "up" && (
        <>
          <ArrowUp aria-hidden="true" strokeWidth={2.5} className="mr-0.5 inline size-3.5 -translate-y-px text-good" />
          <span className="sr-only">Up </span>
        </>
      )}
      {change.direction === "down" && (
        <>
          <ArrowDown aria-hidden="true" strokeWidth={2.5} className="mr-0.5 inline size-3.5 -translate-y-px text-critical" />
          <span className="sr-only">Down </span>
        </>
      )}
      <span className="font-medium">{change.text}</span>{" "}
      <span className={showsVersus ? "text-slate" : "sr-only"}>vs {versus}</span>
    </>
  );
}
