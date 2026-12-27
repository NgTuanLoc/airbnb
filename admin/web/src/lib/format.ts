// Figures and times as the console shows them, in the operator's own time zone. Money is in US dollars, as the site
// charges: whole amounts without cents.
const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const dollarsAndCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export function formatMoney(amount: number) {
  return (Number.isInteger(amount) ? wholeDollars : dollarsAndCents).format(amount);
}

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const DAY_MS = 86_400_000;

// "12:04"
export function formatTime(iso: string) {
  return clock.format(new Date(iso));
}

// The local day `iso` falls on, seen from `now`: "Today", "Yesterday" or "Monday, 21 December".
export function formatDay(iso: string, now: Date) {
  const date = new Date(iso);
  // Rounded: a day with a daylight-saving change is 23 or 25 hours long.
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${weekday.format(date)}, ${dayAndMonth.format(date)}`;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
