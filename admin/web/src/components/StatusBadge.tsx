import { cx } from "../lib/cx";
import { Status, type StatusKind } from "./StatusIcon";

const BOOKINGS: Record<string, StatusKind> = { confirmed: "ok", pending: "wait", declined: "bad", cancelled: "off" };

const capitalized = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

// A room's status as a chip, quiet when listed and dark when not; a booking's as its mark and its word.
export function StatusBadge({ status }: Readonly<{ status: string }>) {
  if (status === "listed" || status === "unlisted") {
    return (
      <span
        className={cx(
          "inline-flex rounded-full px-3 py-0.5 text-small font-semibold whitespace-nowrap",
          status === "listed" ? "bg-tint text-bar-deep" : "bg-ink text-paper",
        )}
      >
        {capitalized(status)}
      </span>
    );
  }
  return <Status kind={BOOKINGS[status] ?? "off"}>{capitalized(status)}</Status>;
}
