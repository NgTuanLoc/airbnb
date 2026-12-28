// Calendar dates as the API sends them ("2026-12-28"), and arithmetic on them, done in UTC where a day is always 24
// hours.
const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");

// The browser's local day.
export function calendarDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function nightsBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}
