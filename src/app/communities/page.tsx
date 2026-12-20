import type { Metadata } from "next";
import { CommunitiesHub } from "@/components/hubs/communities-hub";
import { SeoSummary } from "@/components/seo-summary";
import { PrefetchProvider } from "@/components/discovery/prefetch";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import { COMMUNITY_KINDS, HUB_COMMUNITIES_PAGE_SIZE, type HubCommunitiesPage } from "@/lib/hubs/communities-logic";
import { loadHubCommunities } from "@/lib/hubs/communities-server";
import { loadShellUser, resolveKnownVisitorCity } from "@/lib/hubs/viewer-server";
import { LISTINGS, pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const [title, description] = LISTINGS.communities;
  return pageMeta(title, description, "/communities", undefined, "website", "/og/page/communities");
}

const firstParam = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? "") : (v ?? ""));

export default async function CommunitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const queryCity = firstParam(sp.city);
  const rawCategory = firstParam(sp.category).toUpperCase();
  const initialCategory = (COMMUNITY_CATEGORIES as readonly string[]).includes(rawCategory) ? rawCategory : "";
  const rawKind = firstParam(sp.kind).toUpperCase();
  const initialKind = (COMMUNITY_KINDS as readonly string[]).includes(rawKind) ? rawKind : "";
  const initialQuery = firstParam(sp.q).trim().slice(0, 80);
  const initialAnywhere = firstParam(sp.all) === "1";

  const [user, initialCity] = await Promise.all([loadShellUser(), resolveKnownVisitorCity(queryCity)]);
  const emptyPage: HubCommunitiesPage = { items: [], total: 0, hasMore: false, nextOffset: 0 };
  let initialPage = emptyPage;
  let loadError = "";

  try {
    initialPage = await loadHubCommunities({
      viewerId: user?.id ?? null,
      citySlug: initialCity && !initialAnywhere ? initialCity.slug : null,
      preferredCitySlug: initialCity?.slug ?? null,
      category: initialCategory || null,
      kind: initialKind || null,
      search: initialQuery || null,
      offset: 0,
      limit: HUB_COMMUNITIES_PAGE_SIZE,
    });
  } catch {
    loadError = "We couldn't reach the communities list right now. Please try again.";
  }

  return (
    <>
      <PrefetchProvider value={{ search: "", data: {}, city: initialCity }}>
        <CommunitiesHub
          user={user}
          initialCity={initialCity}
          initialPage={initialPage}
          initialCategory={initialCategory}
          initialKind={initialKind}
          initialQuery={initialQuery}
          initialAnywhere={initialAnywhere}
          loadError={loadError}
        />
      </PrefetchProvider>
      <SeoSummary segments={["communities"]} />
    </>
  );
}
