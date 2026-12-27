import {
  Bar,
  BarChart,
  CartesianGrid,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from "recharts";
import { formatMoney, moneyFormatFor } from "../lib/format";

// One bucket of the income report, ready to draw: what the hosts kept and the platform's fees make the gross.
export type IncomeBucket = Readonly<{ label: string; earnings: number; fees: number; gross: number }>;

// Bottom to top. `color` paints the columns; `swatch` the legend's and the tooltip's keys.
const PARTS = [
  { key: "earnings", name: "Host earnings", color: "var(--color-slot1)", swatch: "bg-slot1" },
  { key: "fees", name: "Platform fees", color: "var(--color-slot2)", swatch: "bg-slot2" },
] as const;

const axisTick = { fill: "var(--color-slate)", fontSize: 12, style: { fontVariantNumeric: "tabular-nums" } };
const GAP_PX = 2;

// Gross per bucket in stacked columns: host earnings under platform fees, at most 24 px wide, rounded on top, with a
// 2 px gap of paper between the parts. The hover tooltip gives a column's numbers, values first.
export function IncomeChart({ buckets }: Readonly<{ buckets: readonly IncomeBucket[] }>) {
  const tick = moneyFormatFor(Math.max(...buckets.map((bucket) => bucket.gross), 0));
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate">
        {PARTS.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${part.swatch}`} />
            {part.name}
          </li>
        ))}
      </ul>
      <BarChart data={buckets} responsive style={{ width: "100%", height: 260 }} margin={{ top: 8, right: 4, left: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--color-rule)" />
        <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--color-rule)" }} tick={axisTick} minTickGap={24} />
        <YAxis tickFormatter={tick} tickLine={false} axisLine={false} tick={axisTick} width={56} />
        <Tooltip content={BucketTooltip} cursor={{ fill: "var(--color-canvas)" }} isAnimationActive={false} />
        <Bar dataKey="earnings" name="Host earnings" stackId="gross" fill={PARTS[0].color} maxBarSize={24} shape={belowTheGap} />
        <Bar dataKey="fees" name="Platform fees" stackId="gross" fill={PARTS[1].color} maxBarSize={24} radius={[4, 4, 0, 0]} />
      </BarChart>
    </div>
  );
}

// The lower part stops 2 px short of the upper one.
function belowTheGap(props: BarShapeProps) {
  const height = Math.max(props.height - GAP_PX, 0);
  return <Rectangle {...props} y={props.y + props.height - height} height={height} />;
}

function BucketTooltip({ active, payload, label }: TooltipContentProps) {
  const bucket: IncomeBucket | undefined = payload?.[0]?.payload;
  if (!active || !bucket) return null;
  return (
    <div className="grid gap-1 rounded-lg border border-rule bg-paper px-3 py-2 text-sm">
      <p className="text-slate">{label}</p>
      <p>
        <span className="font-semibold">{formatMoney(bucket.gross)}</span> <span className="text-slate">gross</span>
      </p>
      {PARTS.toReversed().map((part) => (
        <p key={part.key} className="flex items-center gap-2">
          <span aria-hidden="true" className={`h-0.5 w-3 rounded-full ${part.swatch}`} />
          <span className="font-semibold">{formatMoney(bucket[part.key])}</span>
          <span className="text-slate">{part.name}</span>
        </p>
      ))}
    </div>
  );
}
