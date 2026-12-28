import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export type Column<T> = Readonly<{
  header: string;
  cell: (row: T) => ReactNode;
  // Figures: right-aligned, tabular.
  numeric?: boolean;
  // The row's name, read out with each of its cells.
  rowHeader?: boolean;
}>;

type TableProps<T> = Readonly<{
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  // What an empty list says.
  empty: string;
}>;

// A list as a table between hairlines, the row under the pointer tinted to just past the text (the table sits 12 px
// out on each side); it scrolls sideways inside its section when the screen is narrower than it.
export function Table<T>({ caption, columns, rows, rowKey, empty }: TableProps<T>) {
  if (rows.length === 0) return <p className="py-3 text-muted">{empty}</p>;
  return (
    <div className="-mx-3 overflow-x-auto">
      <table className="w-full border-separate border-spacing-0">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cx(
                  "border-b border-hairline px-3 py-2.5 text-small font-medium whitespace-nowrap text-muted",
                  column.numeric ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="group">
              {columns.map((column) => {
                const Cell = column.rowHeader ? "th" : "td";
                return (
                  <Cell
                    key={column.header}
                    scope={column.rowHeader ? "row" : undefined}
                    className={cx(
                      "border-b border-hairline px-3 py-3.5 align-middle whitespace-nowrap group-last:border-b-0 group-hover:bg-wash first:rounded-l-xl last:rounded-r-xl",
                      column.rowHeader ? "text-left font-semibold" : "font-normal",
                      column.numeric && "text-right font-figures text-title tabular-nums",
                    )}
                  >
                    {column.cell(row)}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A link in a table cell or a fact: ink, red under the pointer.
export const linkClass = "no-underline hover:underline hover:underline-offset-[3px]";
