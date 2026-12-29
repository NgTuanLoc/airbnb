import { Link } from "@tanstack/react-router";
import { PageHeader } from "./PageHeader";

type MissingProps = Readonly<{ what: "room" | "booking" | "account"; to: "/rooms" | "/bookings" | "/accounts" }>;

// A page for something the link names but the API doesn't have, with the way back to its list.
export function Missing({ what, to }: MissingProps) {
  return (
    <>
      <PageHeader title={`This ${what} doesn't exist`} purpose="It may have been deleted, or the link has a typo." />
      <Link
        to={to}
        className="press inline-flex h-11 items-center rounded-full bg-ink px-5 font-semibold text-paper no-underline hover:text-paper"
      >
        Back to {what}s
      </Link>
    </>
  );
}
