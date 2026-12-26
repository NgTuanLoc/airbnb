"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SearchBar, type SearchSegment } from "@/components/design-system";
import { useSearchForm, type SearchValues } from "@/lib/search/use-search-form";
import { cn } from "@/lib/utils";
import type { City } from "@/lib/types";
import { DestinationPanel } from "./destination-panel";
import { DatePanel } from "./date-panel";
import { GuestPanel } from "./guest-panel";

interface HomeSearchBarProps {
  /** The destinations Where suggests. */
  cities: City[];
  onActiveChange?: (active: SearchSegment | null) => void;
  /** The search to start from (a results page's own); empty by default. */
  initial?: SearchValues;
}

export function HomeSearchBar({ cities, onActiveChange, initial }: Readonly<HomeSearchBarProps>) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<SearchSegment | null>(null);
  const form = useSearchForm(initial);
  // Cache Components keep a page hidden for Back: no panel is open when it shows again.
  useLayoutEffect(() => () => setActive(null), []);

  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  useEffect(() => {
    if (!active) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setActive(null);
    }
    function onPointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setActive(null);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [active]);

  function handleSegmentClick(segment: SearchSegment) {
    setActive((current) => (current === segment ? null : segment));
  }

  function handleSearch() {
    router.push(form.url);
  }

  return (
    <div ref={containerRef} className="relative">
      <SearchBar
        values={{ where: form.destination || "Search destinations", when: form.whenLabel, who: form.whoLabel }}
        activeSegment={active}
        onSegmentClick={handleSegmentClick}
        onSearch={handleSearch}
      />
      {active && (
        <div className={cn("search-pop-in absolute top-full z-50 mt-3 rounded-md border border-hairline bg-canvas p-6 shadow-airbnb", active === "who" ? "right-0" : "left-0")}>
          {active === "where" && (
            <DestinationPanel
              value={form.destination}
              suggestions={cities}
              onChange={form.setDestination}
              onSelect={(name) => {
                form.setDestination(name);
                setActive("when");
              }}
            />
          )}
          {active === "when" && <DatePanel checkIn={form.checkIn} checkOut={form.checkOut} onSelect={form.selectDate} />}
          {active === "who" && <GuestPanel value={form.guests} onChange={form.setGuests} />}
        </div>
      )}
    </div>
  );
}
