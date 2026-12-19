"use client";

import ErrorPage from "./error";
import { inter } from "./fonts";
import "./globals.css";

/** The root layout itself failed: this stands in for it, so it brings its own document. */
export default function GlobalError(props: Readonly<{ error: unknown; retry: () => void }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-canvas text-ink antialiased">
        <title>Something went wrong · Airbnb</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
