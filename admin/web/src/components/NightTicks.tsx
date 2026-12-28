import { cx } from "../lib/cx";

// A room's nights in a row of ticks, the booked ones amber: decoration beside the words that count them.
export function NightTicks({ nights, className }: Readonly<{ nights: readonly boolean[]; className?: string }>) {
  return (
    <span aria-hidden="true" className={cx("flex gap-[3px]", className)}>
      {nights.map((booked, night) => (
        <span
          key={night} // NOSONAR: a fixed run of nights, in order; its place is a tick's identity
          className={cx("h-2.5 min-w-0 flex-[0_1_6px] rounded-[1.5px]", booked ? "bg-amber" : "bg-free")}
        />
      ))}
    </span>
  );
}
