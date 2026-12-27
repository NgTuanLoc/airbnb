import { Ban, CircleCheck, CircleDashed, CircleX, Clock, type LucideIcon } from "lucide-react";

// A room's or a booking's status: an icon in its status colour, and the word in the text colour.
const STATUSES: Record<string, { icon: LucideIcon; color: string }> = {
  listed: { icon: CircleCheck, color: "text-good" },
  unlisted: { icon: CircleDashed, color: "text-slate" },
  confirmed: { icon: CircleCheck, color: "text-good" },
  pending: { icon: Clock, color: "text-warning" },
  declined: { icon: CircleX, color: "text-critical" },
  cancelled: { icon: Ban, color: "text-serious" },
};

export function StatusBadge({ status }: Readonly<{ status: string }>) {
  const { icon: Icon, color } = STATUSES[status] ?? {
    icon: CircleDashed,
    color: "text-slate",
  };
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon aria-hidden="true" className={`size-4 ${color}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
