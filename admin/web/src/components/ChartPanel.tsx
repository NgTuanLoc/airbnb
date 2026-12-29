import { useState, type ReactNode } from "react";
import { Panel } from "./Panel";

// A chart's numbers as a table: the first cell of each row names it.
export type ChartTable = Readonly<{
  columns: readonly string[];
  rows: readonly Readonly<{ key: string; cells: readonly string[] }>[];
}>;

type ChartPanelProps = Readonly<{
  title: string;
  table: ChartTable;
  refreshing?: boolean;
  className?: string;
  children: ReactNode;
}>;

// A chart under its heading, with a way to read the same numbers as a table instead.
export function ChartPanel({ title, table, refreshing, className, children }: ChartPanelProps) {
  const [showsTable, setShowsTable] = useState(false);
  return (
    <Panel
      title={title}
      refreshing={refreshing}
      className={className}
      actions={
        <button
          type="button"
          onClick={() => setShowsTable((shown) => !shown)}
          className="min-h-11 cursor-pointer font-semibold underline underline-offset-[3px] hover:text-brand-deep"
        >
          {showsTable ? "View as chart" : "View as table"}
        </button>
      }
    >
      {showsTable ? <DataTable caption={title} table={table} /> : children}
    </Panel>
  );
}

const cell = "border-b border-hairline py-2";

function DataTable({ caption, table }: Readonly<{ caption: string; table: ChartTable }>) {
  const [head, ...figures] = table.columns;
  return (
    <div className="max-h-[344px] overflow-y-auto">
      <table className="w-full font-figures text-title tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-paper">
          <tr>
            <th scope="col" className={`${cell} text-left font-medium text-muted`}>
              {head}
            </th>
            {figures.map((column) => (
              <th key={column} scope="col" className={`${cell} pl-4 text-right font-medium text-muted`}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(({ key, cells: [name, ...values] }) => (
            <tr key={key}>
              <th scope="row" className={`${cell} text-left font-medium`}>
                {name}
              </th>
              {values.map((value, i) => (
                <td key={figures[i]} className={`${cell} pl-4 text-right`}>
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
