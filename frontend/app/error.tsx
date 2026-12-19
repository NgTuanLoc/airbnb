"use client";

import { useEffect } from "react";
import { Button, buttonClassName } from "@/components/design-system";
import { reportError } from "@/lib/observability/report-error";

/** Shown in place of a page that failed to render. */
export default function ErrorPage({ error, retry }: Readonly<{ error: unknown; retry: () => void }>) {
  useEffect(() => reportError(error), [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-[680px] flex-col items-center justify-center gap-4 px-6 md:px-10 text-center">
      <div role="alert" className="flex flex-col gap-4">
        <h1 className="text-display-lg text-ink">Something went wrong</h1>
        <p className="text-body-md text-muted">We couldn&apos;t show this page. Try again in a moment.</p>
        {digest && <p className="text-body-sm text-muted">Error code: {digest}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-4">
        <Button onClick={() => retry()}>Try again</Button>
        {/* A full page load, not a <Link>: it also clears whatever state broke. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={buttonClassName("secondary")}>Back to home</a>
      </div>
    </main>
  );
}
