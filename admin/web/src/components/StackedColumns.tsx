import {
  Bar,
  BarChart,
  BarStack,
  CartesianGrid,
  LabelList,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type LabelProps,
  type TooltipContentProps,
} from "recharts";

// One part of every column. `color` paints the columns; `swatch` (a class) the legend's and the tooltip's keys.
export type StackPart<K extends string> = Readonly<{ key: K; name: string; color: string; swatch: string }>;

type Column<K extends string> = Readonly<{ label: string } & Record<K, number>>;

type StackedColumnsProps<K extends string> = Readonly<{
  columns: readonly Column<K>[];
  // Bottom to top.
  parts: readonly StackPart<K>[];
  // A value in the tooltip or on a cap, and a tick on the value axis.
  format: (value: number) => string;
  tick: (value: number) => string;
  // What the tooltip calls a column's total: "gross", "in all".
  totalName: string;
  // The busiest column's total on its cap.
  labelsBusiest?: boolean;
}>;

const axisTick = { fill: "var(--color-slate)", fontSize: 12, style: { fontVariantNumeric: "tabular-nums" } };
const GAP_PX = 2;

// Columns of parts stacked from one baseline: at most 24 px wide, the stack rounded on top, a 2 px gap of paper between
// its parts; a legend above; on hover, a column's numbers, values first.
export function StackedColumns<K extends string>(props: StackedColumnsProps<K>) {
  const { columns, parts, format, tick, totalName, labelsBusiest } = props;
  const data = columns.map((column) => ({ ...column, total: parts.reduce((sum, part) => sum + column[part.key], 0) }));
  const highest = Math.max(0, ...data.map((column) => column.total));
  const busiest = labelsBusiest && highest > 0 ? data.findIndex((column) => column.total === highest) : -1;
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${part.swatch}`} />
            {part.name}
          </li>
        ))}
      </ul>
      <BarChart data={data} responsive style={{ width: "100%", height: 260 }} margin={{ top: 20, right: 4, left: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--color-rule)" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={{ stroke: "var(--color-rule)" }}
          tick={axisTick}
          minTickGap={24}
        />
        <YAxis
          tickFormatter={tick}
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          tick={axisTick}
          width={56}
        />
        <Tooltip
          content={<ColumnTooltip parts={parts} format={format} totalName={totalName} />}
          cursor={{ fill: "var(--color-canvas)" }}
          isAnimationActive={false}
        />
        <BarStack radius={[4, 4, 0, 0]}>
          {parts.map((part, i) => {
            const isTop = i === parts.length - 1;
            return (
              <Bar
                key={part.key}
                dataKey={part.key}
                name={part.name}
                fill={part.color}
                maxBarSize={24}
                shape={isTop ? undefined : belowTheGap}
              >
                {isTop && busiest >= 0 && (
                  <LabelList dataKey="total" content={(label: LabelProps) => capLabel(label, busiest, format)} />
                )}
              </Bar>
            );
          })}
        </BarStack>
      </BarChart>
    </div>
  );
}

// A lower part stops 2 px short of the one above it.
function belowTheGap(props: BarShapeProps) {
  const height = Math.max(props.height - GAP_PX, 0);
  return <Rectangle {...props} y={props.y + props.height - height} height={height} />;
}

// The total over the busiest column (the top part's box ends where the column does).
function capLabel({ index, value, viewBox }: LabelProps, busiest: number, format: (value: number) => string) {
  if (index !== busiest || !viewBox || !("width" in viewBox)) return null;
  return (
    <text
      x={viewBox.x + viewBox.width / 2}
      y={viewBox.y - 6}
      textAnchor="middle"
      fill="var(--color-ink)"
      fontSize={12}
      fontWeight={600}
    >
      {format(Number(value))}
    </text>
  );
}

// Recharts clones the element with the hovered column's active and payload.
type ColumnTooltipProps<K extends string> = Readonly<{
  active?: TooltipContentProps["active"];
  payload?: TooltipContentProps["payload"];
  parts: readonly StackPart<K>[];
  format: (value: number) => string;
  totalName: string;
}>;

function ColumnTooltip<K extends string>({ active, payload, parts, format, totalName }: ColumnTooltipProps<K>) {
  const column: (Column<K> & { total: number }) | undefined = payload?.[0]?.payload;
  if (!active || !column) return null;
  return (
    <div className="grid gap-1 rounded-lg border border-rule bg-paper px-3 py-2 text-sm">
      <p className="text-slate">{column.label}</p>
      <p>
        <span className="font-semibold">{format(column.total)}</span> <span className="text-slate">{totalName}</span>
      </p>
      {parts.toReversed().map((part) => (
        <p key={part.key} className="flex items-center gap-2">
          <span aria-hidden="true" className={`h-0.5 w-3 rounded-full ${part.swatch}`} />
          <span className="font-semibold">{format(column[part.key])}</span>
          <span className="text-slate">{part.name}</span>
        </p>
      ))}
    </div>
  );
}
