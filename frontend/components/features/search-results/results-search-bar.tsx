"use client";

import { useSearchParams } from "next/navigation";
import { StickyHomeSearch } from "@/components/features/search-bar/sticky-home-search";
import { searchValuesFrom } from "@/lib/search/use-search-form";
import type { City } from "@/lib/types";

/** The results page's search, started from its address so it can be changed there; a new address starts it afresh. */
export function ResultsSearchBar({ cities, location }: Readonly<{ cities: City[]; location: string }>) {
  const params = useSearchParams();
  return <StickyHomeSearch key={`${location}?${params}`} cities={cities} initial={searchValuesFrom(location, params)} />;
}
