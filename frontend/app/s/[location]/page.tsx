import "maplibre-gl/dist/maplibre-gl.css";
import { Suspense } from "react";
import { TopNav } from "@/components/design-system";
import { SearchResults } from "@/components/features/search-results/search-results";

export default async function SearchPage({ params }: Readonly<{ params: Promise<{ location: string }> }>) {
  const { location } = await params;
  const decoded = decodeURIComponent(location);

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav active="homes" />
      <main id="main" className="flex flex-1 flex-col">
        <Suspense fallback={<div className="px-6 py-8 text-body-md text-muted">Loading stays…</div>}>
          <SearchResults location={decoded} />
        </Suspense>
      </main>
    </div>
  );
}
