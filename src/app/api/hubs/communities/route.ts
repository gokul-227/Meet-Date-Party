// Read-only paginated API for the /communities hub (filtering, All cities toggle, Show more).
import { NextResponse } from "next/server";
import { viewer } from "@/lib/security";
import { loadHubCommunities } from "@/lib/hubs/communities-server";
import { HUB_COMMUNITIES_PAGE_SIZE } from "@/lib/hubs/communities-logic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseBoundedInt(raw: string | null, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

export async function GET(req: Request) {
  try {
    const user = await viewer();
    const url = new URL(req.url);
    const sp = url.searchParams;
    const data = await loadHubCommunities({
      viewerId: user?.id ?? null,
      citySlug: sp.get("city")?.slice(0, 120) || null,
      preferredCitySlug: sp.get("preferCity")?.slice(0, 120) || null,
      category: sp.get("category")?.slice(0, 40) || null,
      kind: sp.get("kind")?.slice(0, 40) || null,
      search: sp.get("q")?.slice(0, 80) || null,
      offset: parseBoundedInt(sp.get("offset"), 0, 0, 10000),
      limit: parseBoundedInt(sp.get("limit"), HUB_COMMUNITIES_PAGE_SIZE, 1, 48),
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Couldn't load communities right now. Please try again." }, { status: 500 });
  }
}
