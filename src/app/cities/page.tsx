import type { Metadata } from "next";
import { CitiesHub } from "@/components/hubs/cities-hub";
import { SeoSummary } from "@/components/seo-summary";
import { PrefetchProvider } from "@/components/discovery/prefetch";
import { loadHubCities } from "@/lib/hubs/cities-server";
import { loadShellUser, resolveKnownVisitorCity } from "@/lib/hubs/viewer-server";
import { LISTINGS, pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const [title, description] = LISTINGS.cities;
  return pageMeta(title, description, "/cities", undefined, "website", "/og/page/cities");
}

export default async function CitiesPage() {
  const [user, initialCity] = await Promise.all([loadShellUser(), resolveKnownVisitorCity()]);
  let cities: Awaited<ReturnType<typeof loadHubCities>> = [];
  let loadError = "";
  try {
    cities = await loadHubCities();
  } catch {
    loadError = "We couldn't reach the city list right now. Please try again.";
  }

  return (
    <>
      <PrefetchProvider value={{ search: "", data: {}, city: initialCity }}>
        <CitiesHub user={user} cities={cities} loadError={loadError} />
      </PrefetchProvider>
      <SeoSummary segments={["cities"]} />
    </>
  );
}
