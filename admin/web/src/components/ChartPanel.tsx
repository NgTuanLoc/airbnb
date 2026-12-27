import { useState, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { Panel } from "./Panel";

// A chart's numbers as a table: the first cell of each row names it.
export type ChartTable = Readonly<{
  columns: readonly string[];
  rows: readonly Readonly<{ key: string; cells: readonly string[] }>[];
}>;

type ChartPanelProps = Readonly<{ title: string; table: ChartTable; refreshing?: boolean; children: ReactNode }>;

// A chart in a panel, with a Table toggle that shows the same numbers: the way to read them without the chart.
export function ChartPanel({ title, table, refreshing, children }: ChartPanelProps) {
  const [showsTable, setShowsTable] = useState(false);
  return (
    <Panel
      title={title}
      refreshing={refreshing}
      actions={
        <button
          type="button"
          aria-pressed={showsTable}
          onClick={() => setShowsTable((shown) => !shown)}
          className="rounded-md border border-rule px-2.5 py-1 text-sm text-slate hover:text-ink aria-pressed:bg-canvas aria-pressed:font-medium aria-pressed:text-ink"
        >
          Table
        </button>
      }
    >
      {showsTable ? <DataTable caption={title} table={table} /> : children}
    </Panel>
  );
}

function DataTable({ caption, table }: Readonly<{ caption: string; table: ChartTable }>) {
  const [head, ...figures] = table.columns;
  return (
    <div className="max-h-[22rem] overflow-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-paper">
          <tr>
            <th scope="col" className="pb-2 text-left font-medium text-slate">
              {head}
            </th>
            {figures.map((column) => (
              <th key={column} scope="col" className="pb-2 pl-4 text-right font-medium text-slate">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {table.rows.map(({ key, cells: [name, ...values] }) => (
            <tr key={key}>
              <th scope="row" className="py-1.5 text-left font-normal">
                {name}
              </th>
              {values.map((value, i) => (
                <td key={figures[i]} className={cx("py-1.5 pl-4 text-right tabular-nums")}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
