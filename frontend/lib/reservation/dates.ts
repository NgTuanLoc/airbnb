/** A calendar day as YYYY-MM-DD from the Date's local fields, so a local midnight never becomes the previous day. */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const formatDay = (isoDate: string) => dayFormat.format(new Date(`${isoDate}T00:00:00Z`));

/** "Mar 5, 2026 – Mar 8, 2026" for two YYYY-MM-DD dates. */
export function formatDateRange(checkIn: string, checkOut: string): string {
  return `${formatDay(checkIn)} – ${formatDay(checkOut)}`;
}

const MS_PER_NIGHT = 86_400_000;

/** Whole nights from check-in to check-out; 0 when check-out isn't after check-in. */
export function nightsBetween(checkIn: Date, checkOut: Date): number {
  return Math.max(0, Math.round((checkOut.getTime() - checkIn.getTime()) / MS_PER_NIGHT));
}
