import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { StatusIcon } from "./StatusIcon";

const card = "mx-auto mt-16 grid max-w-md justify-items-start gap-3 rounded-panel bg-panel p-7";

// A page that couldn't load: what went wrong, and a way to try again.
export function RouteError({ error, reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  return (
    <div role="alert" className={card}>
      <StatusIcon kind="bad" />
      <p className="font-semibold">{error instanceof Error ? error.message : String(error)}</p>
      <button
        type="button"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
        className="press h-11 cursor-pointer rounded-full bg-mist px-5 font-semibold"
      >
        Try again
      </button>
    </div>
  );
}

export function NotFound() {
  return (
    <div className={card}>
      <p className="font-semibold">There's no page here.</p>
      <Link to="/" className="font-semibold">
        Go to the overview
      </Link>
    </div>
  );
}
