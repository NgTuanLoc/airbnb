import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export type Column<T> = Readonly<{
  header: string;
  cell: (row: T) => ReactNode;
  // Right-aligned, with tabular figures.
  numeric?: boolean;
}>;

type TableProps<T> = Readonly<{
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  // What an empty list says.
  empty: string;
}>;

// A list as a table that scrolls sideways inside its panel when the screen is narrower than it.
export function Table<T>({ caption, columns, rows, rowKey, empty }: TableProps<T>) {
  if (rows.length === 0) return <p className="text-slate">{empty}</p>;
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-rule">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cx(
                  "pb-2 pl-6 font-medium whitespace-nowrap text-slate first:pl-0",
                  column.numeric ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-canvas/60">
              {columns.map((column) => (
                <td
                  key={column.header}
                  className={cx(
                    "py-2.5 pl-6 align-middle whitespace-nowrap first:pl-0",
                    column.numeric && "text-right tabular-nums",
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A link in a table cell or a fact: underlined on hover.
export const linkClass = "underline decoration-transparent underline-offset-[3px] hover:decoration-ink";
