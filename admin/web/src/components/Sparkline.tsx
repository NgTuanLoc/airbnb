import { cx } from "../lib/cx";

// A figure's trend over its range, beside the figure: a slate line from zero to the highest value, the latest point a
// dot in slot 1 with a ring of paper. It stretches to the box `className` gives it. Decoration: the numbers are in the
// charts' tables.
export function Sparkline({ values, className }: Readonly<{ values: readonly number[]; className: string }>) {
  if (values.length < 2) return null;
  const highest = Math.max(...values, 0);
  // 32 units tall, 2 spare at the top and bottom for the line's width.
  const y = (value: number) => (highest > 0 ? 30 - (value / highest) * 28 : 30);
  const points = values.map((value, i) => `${(i / (values.length - 1)) * 100},${y(value)}`).join(" ");
  const lastY = y(values.at(-1) ?? 0);
  // Strokes keep their pixel width however the box stretches; a zero-length line with round caps draws a round dot.
  const pixels = { vectorEffect: "non-scaling-stroke", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg aria-hidden="true" viewBox="0 0 100 32" preserveAspectRatio="none" className={cx("overflow-visible", className)}>
      <polyline points={points} fill="none" stroke="var(--color-slate)" strokeWidth={1.5} {...pixels} />
      <line x1={100} y1={lastY} x2={100} y2={lastY} stroke="var(--color-paper)" strokeWidth={12} {...pixels} />
      <line x1={100} y1={lastY} x2={100} y2={lastY} stroke="var(--color-slot1)" strokeWidth={8} {...pixels} />
    </svg>
  );
}
