import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Brand } from "./BrandMark";
import { HeaderSearch } from "./HeaderSearch";
import { SessionMenu } from "./SessionMenu";

const PAGES = [
  { to: "/", label: "Overview" },
  { to: "/activity", label: "Activity" },
  { to: "/rooms", label: "Rooms" },
  { to: "/bookings", label: "Bookings" },
  { to: "/income", label: "Income" },
  { to: "/accounts", label: "Accounts" },
] as const;

// Every signed-in page: the header (the brand, the pages, the search and the round menu) over the page, 1344 px wide
// at most. Below 900 px the pages take a row of their own, the search the next.
export function Layout() {
  return (
    <div className="min-h-dvh px-[clamp(16px,3.4vw,48px)] pb-18">
      <div className="mx-auto max-w-[1344px]">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5">
          <div className="flex flex-[1_1_140px]">
            <Link to="/" className="flex min-h-11 items-center text-ink no-underline">
              <Brand />
            </Link>
          </div>
          <PageLinks />
          <div className="contents wide:flex wide:flex-[1_1_140px] wide:items-center wide:justify-end wide:gap-2">
            <HeaderSearch className="order-4 w-full wide:order-none wide:w-[210px]" />
            <SessionMenu />
          </div>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// The six pages as pills, the open one marked. On a phone they scroll sideways, so the open one is brought to the
// middle, again once the fonts are in (they widen the pills).
function PageLinks() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const centre = () => {
      const current = nav.current?.querySelector<HTMLElement>("[aria-current='page']");
      if (!nav.current || !current) return;
      const offset = current.offsetLeft - nav.current.offsetLeft;
      nav.current.scrollLeft = offset - (nav.current.clientWidth - current.offsetWidth) / 2;
    };
    centre();
    void document.fonts?.ready.then(centre);
  }, [pathname]);

  return (
    <nav
      ref={nav}
      aria-label="Pages"
      className="no-scrollbar order-3 w-full overflow-x-auto wide:order-none wide:w-auto"
    >
      <ul className="flex gap-0.5">
        {PAGES.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: to === "/", includeSearch: false }}
              className="flex h-11 items-center gap-2 rounded-full px-4 whitespace-nowrap no-underline"
              activeProps={{ className: "bg-soft font-semibold text-ink" }}
              inactiveProps={{ className: "font-medium text-muted hover:text-ink" }}
            >
              {({ isActive }) => (
                <>
                  {isActive && <span aria-hidden="true" className="h-[11px] w-2 rounded-[2px] bg-amber" />}
                  {label}
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
