import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";

// A page that couldn't load: what went wrong, and a way to try again.
export function RouteError({ error, reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  return (
    <div role="alert" className="mx-auto mt-16 grid max-w-md justify-items-start gap-3 rounded-panel border border-rule bg-paper p-6">
      <CircleAlert aria-hidden="true" className="size-5 text-critical" />
      <p className="font-medium">{error instanceof Error ? error.message : String(error)}</p>
      <button
        type="button"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
        className="rounded-md border border-rule px-3 py-1.5 hover:bg-canvas"
      >
        Try again
      </button>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="mx-auto mt-16 grid max-w-md gap-2 rounded-panel border border-rule bg-paper p-6">
      <p className="font-medium">There's no page here.</p>
      <Link to="/" className="text-slate underline underline-offset-2 hover:text-ink">
        Go to the overview
      </Link>
    </div>
  );
}
