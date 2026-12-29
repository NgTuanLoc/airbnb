import { cx } from "../lib/cx";
import { formatCount } from "../lib/format";

// How many a filter pill holds, beside its name (the pill's class is lib/pill's).
export function PillCount({ count, current }: Readonly<{ count: number | undefined; current: boolean }>) {
  if (count === undefined) return null;
  return <span className={cx("font-medium", current ? "text-haze" : "text-faint")}>{formatCount(count)}</span>;
}
