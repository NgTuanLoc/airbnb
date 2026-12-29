import type { ReactNode } from "react";

export type Fact = readonly [term: string, value: ReactNode];

// A thing's facts in rows over hairlines: the term on the left, the value on the right.
export function FactList({ facts }: Readonly<{ facts: readonly Fact[] }>) {
  return (
    <dl className="pt-2.5">
      {facts.map(([term, value]) => (
        <div key={term} className="flex items-center justify-between gap-4 border-t border-line py-3.5">
          <dt className="text-muted">{term}</dt>
          <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
