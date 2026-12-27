import type { ReactNode } from "react";

// A page's name, what it's for in one line, and its filters on the right.
export function PageHeader({ title, purpose, filters }: Readonly<{ title: string; purpose: string; filters?: ReactNode }>) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-slate">{purpose}</p>
      </div>
      {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
    </header>
  );
}
