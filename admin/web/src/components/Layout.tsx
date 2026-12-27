import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { Activity, BedDouble, CalendarCheck, Gauge, LogOut, Menu, Users, Wallet, X } from "lucide-react";
import { useRef, useState } from "react";
import { signOut } from "../api/session";
import { Brand } from "./BrandMark";
import { ServiceLights } from "./ServiceLights";
import { ThemeSwitch } from "./ThemeSwitch";

const pages = [
  { to: "/", label: "Overview", icon: Gauge },
  { to: "/activity", label: "Activity", icon: Activity },
  { to: "/rooms", label: "Rooms", icon: BedDouble },
  { to: "/bookings", label: "Bookings", icon: CalendarCheck },
  { to: "/income", label: "Income", icon: Wallet },
  { to: "/accounts", label: "Accounts", icon: Users },
] as const;

// Every signed-in page: the rail on the left (in a menu below 1024 px) and the page beside it.
export function Layout() {
  const menu = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  function openMenu() {
    setMenuOpen(true);
    menu.current?.showModal();
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-r border-rule bg-paper lg:block">
        <Rail />
      </aside>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-rule bg-paper px-4 py-3 lg:hidden">
        <Brand />
        <button type="button" onClick={openMenu} aria-label="Open the menu" className="rounded-md p-2 hover:bg-canvas">
          <Menu aria-hidden="true" className="size-5" />
        </button>
      </header>
      <dialog
        ref={menu}
        onClose={() => setMenuOpen(false)}
        aria-label="Menu"
        className="m-0 h-dvh max-h-none w-[260px] max-w-[85vw] border-r border-rule bg-paper p-0 text-ink backdrop:bg-[#12161d]/60"
      >
        {menuOpen && (
          <div className="relative h-full">
            <button
              type="button"
              onClick={() => menu.current?.close()}
              aria-label="Close the menu"
              className="absolute top-5 right-3 rounded-md p-1.5 hover:bg-canvas"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
            <Rail onNavigate={() => menu.current?.close()} />
          </div>
        )}
      </dialog>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-10">
        <div className="mx-auto max-w-[1200px]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function Rail({ onNavigate }: Readonly<{ onNavigate?: () => void }>) {
  return (
    <div className="flex h-full flex-col gap-8 overflow-y-auto px-3 py-6">
      <Brand />
      <nav aria-label="Pages">
        <ul className="grid gap-0.5">
          {pages.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                onClick={onNavigate}
                activeOptions={{ exact: to === "/", includeSearch: false }}
                className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors"
                activeProps={{ className: "bg-canvas font-medium text-ink" }}
                inactiveProps={{ className: "text-slate hover:bg-canvas hover:text-ink" }}
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <ServiceLights />
      <div className="mt-auto grid gap-2 border-t border-rule pt-4">
        <ThemeSwitch />
        <SignOutButton />
      </div>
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
      className="flex items-center gap-3 rounded-md px-2 py-2 text-slate transition-colors hover:bg-canvas hover:text-ink"
    >
      <LogOut aria-hidden="true" className="size-4" />
      Sign out
    </button>
  );
}
