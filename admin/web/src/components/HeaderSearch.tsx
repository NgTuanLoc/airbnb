import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { SearchBox } from "./SearchBox";

const LABELS = { "/rooms": "Search rooms", "/bookings": "Search bookings", "/accounts": "Search accounts" } as const;
type List = keyof typeof LABELS;

// The list the header's search looks in: bookings or accounts while one of theirs is open, rooms elsewhere.
function searchTarget(pathname: string): List {
  for (const list of ["/bookings", "/accounts"] as const) {
    if (pathname === list || pathname.startsWith(`${list}/`)) return list;
  }
  return "/rooms";
}

// The header's search: on its list it keeps that list's filters; elsewhere it opens the list with just the search.
export function HeaderSearch({ className }: Readonly<{ className?: string }>) {
  const location = useLocation();
  const navigate = useNavigate();
  const target = searchTarget(location.pathname);
  const onList = location.pathname === target;
  const onSearch = useCallback(
    (value: string | undefined) =>
      void navigate({
        to: target,
        search: (prev) => (onList ? { ...prev, search: value, page: 1 } : { search: value }),
      }),
    [navigate, target, onList],
  );
  return (
    <SearchBox
      key={target}
      label={LABELS[target]}
      value={onList ? location.search.search : undefined}
      onSearch={onSearch}
      className={className}
    />
  );
}
