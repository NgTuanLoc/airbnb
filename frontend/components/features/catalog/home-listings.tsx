"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { CATEGORIES } from "@/lib/types";
import { useListings } from "@/lib/hooks/use-listings";
import { Button } from "@/components/design-system";
import { CategoryStrip } from "./category-strip";
import { PropertyGrid } from "./property-grid";

const PLACES_AT_ONCE = 24;

export function HomeListings() {
  const [active, setActive] = useState<string>("All");
  const [shown, setShown] = useState(PLACES_AT_ONCE);
  const { data = [], isLoading, isError, isPlaceholderData } = useListings(active);

  function selectCategory(category: string) {
    setActive(category);
    setShown(PLACES_AT_ONCE);
  }

  return (
    <div className="flex flex-col gap-6">
      <CategoryStrip categories={CATEGORIES} active={active} onSelect={selectCategory} />
      {isError ? (
        <p className="text-body-md text-error">Something went wrong loading places. Please try again.</p>
      ) : (
        <div className={cn("transition-opacity duration-200", isPlaceholderData && "opacity-60")}>
          <PropertyGrid listings={data.slice(0, shown)} isLoading={isLoading} />
        </div>
      )}
      {data.length > shown && (
        <Button variant="secondary" className="self-center" onClick={() => setShown(shown + PLACES_AT_ONCE)}>
          Show more
        </Button>
      )}
    </div>
  );
}
