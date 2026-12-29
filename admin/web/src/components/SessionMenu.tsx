import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { servicesQuery, signOut } from "../api/session";
import { cx } from "../lib/cx";
import { summarize } from "../lib/services";
import { ServiceLights } from "./ServiceLights";
import { ThemeToggle } from "./ThemeToggle";

const DOTS = { warn: "bg-amber", bad: "bg-brand" } as const;

// The round button at the header's end: the services' lights, the theme and Sign out. A dot on it shows the worst
// service, and its name says how they are; Escape or a click outside closes it.
export function SessionMenu() {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { text, worst } = summarize(useQuery(servicesQuery));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex-none">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Services, theme and sign out: ${text}`}
        onClick={() => setOpen(!open)}
        className="press relative grid size-11 cursor-pointer place-items-center rounded-full bg-ink text-paper"
      >
        <UserRound aria-hidden="true" className="size-5" />
        {worst && (
          <span
            aria-hidden="true"
            className={cx("absolute -top-0.5 -right-0.5 size-3.5 rounded-full ring-2 ring-paper", DOTS[worst])}
          />
        )}
      </button>
      {open && (
        <div
          id={id}
          className="absolute top-full right-0 z-20 mt-2 w-72 max-w-[calc(100vw-32px)] rounded-card bg-paper p-5 shadow-[0_18px_48px_rgb(14_42_48/0.18)] ring-1 ring-hairline"
        >
          <ServiceLights />
          <ThemeToggle />
          <SignOutButton />
        </div>
      )}
    </div>
  );
}

function SignOutButton() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function leave() {
    await signOut();
    await navigate({ to: "/sign-in" });
    queryClient.clear();
  }

  return (
    <button
      type="button"
      onClick={() => void leave()}
      className="press mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-mist font-semibold"
    >
      <LogOut aria-hidden="true" className="size-4" />
      Sign out
    </button>
  );
}
