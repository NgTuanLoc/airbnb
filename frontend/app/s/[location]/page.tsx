import "maplibre-gl/dist/maplibre-gl.css";
import { Suspense } from "react";
import { TopNav } from "@/components/design-system";
import { ResultsSearchBar } from "@/components/features/search-results/results-search-bar";
import { SearchResults } from "@/components/features/search-results/search-results";
import { getRepositories } from "@/lib/repositories";

export default async function SearchPage({ params }: Readonly<{ params: Promise<{ location: string }> }>) {
  const { location } = await params;
  const decoded = decodeURIComponent(location);
  const cities = await getRepositories().cities.findAll();

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav active="homes" />
      <Suspense fallback={null}>
        <ResultsSearchBar cities={cities} location={decoded} />
      </Suspense>
      <main id="main" className="flex flex-1 flex-col">
        <Suspense fallback={<div className="px-6 py-8 text-body-md text-muted">Loading stays…</div>}>
          <SearchResults location={decoded} />
        </Suspense>
      </main>
    </div>
  );
}
