import { Link } from "@tanstack/react-router";
import { useId, useState, type ReactNode } from "react";
import type { AuditEntry, NamedEntries } from "../api/audit";
import { describe, type Names, type Part } from "../lib/activity";
import { cx } from "../lib/cx";
import { formatDay, formatTime } from "../lib/format";
import { LoadError } from "./LoadError";

type FeedProps = Readonly<{
  entries: readonly AuditEntry[];
  names: Names;
  // When the entries were read (ms): "Today" is that day.
  asOf: number;
  // Polling: entries that arrive slide in with the pulse mark.
  live?: boolean;
  // Each entry's trace id under it, to find the request in the Aspire dashboard.
  showsTraces?: boolean;
}>;

type FeedContentProps = Readonly<{
  feed?: NamedEntries;
  asOf: number;
  live?: boolean;
  showsTraces?: boolean;
  error: Error | null;
  onRetry: () => void;
}>;

// The feed; or, with no entries, why: it couldn't be read, or nothing has happened yet.
export function FeedContent({ feed, asOf, live, showsTraces, error, onRetry }: FeedContentProps) {
  if (!feed?.entries.length) {
    if (error) return <LoadError what="the activity" error={error} onRetry={onRetry} />;
    return <p className="text-muted">Nothing yet. What happens on the site shows up here.</p>;
  }
  return <Feed entries={feed.entries} names={feed.names} asOf={asOf} live={live} showsTraces={showsTraces} />;
}

// The live mark: a pulsing red dot (still under reduced motion) and what it means.
export function LiveLabel({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p className="flex items-center gap-2 text-small font-medium text-muted">
      <span aria-hidden="true" className="size-2 rounded-full bg-brand motion-safe:animate-pulse" />
      {children}
    </p>
  );
}

// The audit trail in sentences, newest first, under a heading per day ("Today", "Yesterday", "Monday, 21 December").
export function Feed({ entries, names, asOf, live = false, showsTraces = false }: FeedProps) {
  const arrived = useArrivals(entries);
  return (
    <div className="grid gap-6">
      {byDay(entries, new Date(asOf)).map((day) => (
        <Day key={day.label} label={day.label}>
          {day.entries.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              names={names}
              isNew={live && arrived.has(entry.id)}
              showsTrace={showsTraces}
            />
          ))}
        </Day>
      ))}
    </div>
  );
}

function Day({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="pb-2 text-small font-semibold text-muted">
        {label}
      </h3>
      <ol>{children}</ol>
    </section>
  );
}

type EntryProps = Readonly<{ entry: AuditEntry; names: Names; isNew: boolean; showsTrace: boolean }>;

function Entry({ entry, names, isNew, showsTrace }: EntryProps) {
  return (
    <li
      data-new={isNew || undefined}
      className={cx(
        "grid grid-cols-[3.5rem_1fr] gap-3 border-t border-hairline py-3.5",
        isNew && "motion-safe:animate-enter",
      )}
    >
      <time dateTime={entry.occurredAt} className="text-muted">
        {formatTime(entry.occurredAt)}
      </time>
      <div className="min-w-0">
        <p>
          {isNew && (
            <>
              <span
                aria-hidden="true"
                className="mr-2 inline-block size-2 rounded-full bg-brand motion-safe:animate-fade"
              />
              <span className="sr-only">New: </span>
            </>
          )}
          <Sentence parts={describe(entry, names)} />
        </p>
        {showsTrace && entry.traceId && (
          <p className="mt-0.5 text-caption text-muted">
            Trace <code className="font-mono break-all select-all">{entry.traceId}</code>
          </p>
        )}
      </div>
    </li>
  );
}

const routes = { account: "/accounts/$id", room: "/rooms/$id", booking: "/bookings/$id" } as const;

function Sentence({ parts }: Readonly<{ parts: Part[] }>) {
  return parts.map((part) =>
    typeof part === "string" ? (
      part
    ) : (
      <Link
        key={`${part.kind}:${part.id}`}
        to={routes[part.kind]}
        params={{ id: part.id }}
        className="font-semibold underline decoration-axis underline-offset-[3px] hover:decoration-ink"
      >
        {part.text}
      </Link>
    ),
  );
}

// Entries in a row on the same local day, in order.
function byDay(entries: readonly AuditEntry[], now: Date) {
  const days: { label: string; entries: AuditEntry[] }[] = [];
  for (const entry of entries) {
    const label = formatDay(entry.occurredAt, now);
    const last = days.at(-1);
    if (last?.label === label) last.entries.push(entry);
    else days.push({ label, entries: [entry] });
  }
  return days;
}

// The entries above the one that was newest before the latest change: they arrived since. Everything shown at first
// is old; when the feed had nothing, whatever comes is new.
function useArrivals(entries: readonly AuditEntry[]) {
  const newest = entries[0]?.id;
  const [seen, setSeen] = useState({ newest, previous: newest });
  if (seen.newest !== newest) setSeen({ newest, previous: seen.newest });
  const cut = seen.previous === undefined ? entries.length : entries.findIndex((entry) => entry.id === seen.previous);
  return new Set(entries.slice(0, Math.max(cut, 0)).map((entry) => entry.id));
}
