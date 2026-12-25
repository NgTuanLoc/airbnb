import { getAuthGateway, type ActivityEntry, type RequestContext } from "@/lib/auth/gateway";
import { providerLabel } from "@/lib/auth/oauth-errors";
import { logError } from "@/lib/observability/log";

interface RecentActivityProps {
  token: string;
  context: RequestContext;
  /** Provider names by key, from the account's connections: "sso-acme" reads as "Acme Corp". */
  names: Record<string, string>;
}

// The server doesn't know the visitor's time zone, so times say theirs: UTC, 24-hour.
const when = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC",
});

/** The event in words, or null for one this page doesn't know. */
function inWords({ action, method }: ActivityEntry, names: Record<string, string>): string | null {
  const provider = method && (names[method] ?? providerLabel(method));
  switch (action) {
    case "account.registered":
      return method === "password" ? "Account created" : `Account created with ${provider}`;
    case "account.signed-in":
      return method === "password" ? "Logged in with your password" : `Logged in with ${provider}`;
    case "account.signed-out":
      return "Logged out";
    case "account.connection-added":
      return `Connected ${provider}`;
    case "account.connection-removed":
      return `Disconnected ${provider}`;
    default:
      return null;
  }
}

/** Login & security's recent activity, from the audit trail. The audit service is optional: failing, it only says so. */
export async function RecentActivity({ token, context, names }: Readonly<RecentActivityProps>) {
  const entries = await getAuthGateway().activity(token, context).catch((error: unknown) => {
    logError("Reading the account's recent activity failed", error);
    return null;
  });
  if (!entries) return <p className="text-body-sm text-muted">{"Your recent activity isn't available right now."}</p>;

  const rows = entries.flatMap((entry) => {
    const text = inWords(entry, names);
    return text ? [{ entry, text }] : [];
  });
  if (rows.length === 0) return <p className="text-body-sm text-muted">No activity yet.</p>;
  return (
    <ul className="flex flex-col divide-y divide-hairline rounded-md border border-hairline">
      {rows.map(({ entry, text }) => (
        <li key={`${entry.occurredAt}|${entry.action}`} className="flex flex-col gap-1 p-4">
          <p className="text-title-sm text-ink">{text}</p>
          <p className="text-body-sm text-muted">
            <time dateTime={entry.occurredAt}>{when.format(new Date(entry.occurredAt))} UTC</time>
            {entry.ip && ` · ${entry.ip}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
