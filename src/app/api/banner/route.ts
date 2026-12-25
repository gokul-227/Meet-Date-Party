// GET /api/banner: the site-wide announcement (PlatformSetting site.maintenanceBanner, set in the admin console
// › Configuration or with `/mdp announce create`). Cached 60 s at the edge.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let text = "";
  try {
    const s = await db.platformSetting.findUnique({ where: { key: "site.maintenanceBanner" } });
    text = typeof s?.value === "string" ? s.value.slice(0, 300) : "";
  } catch {
    return NextResponse.json({ text: "" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  return NextResponse.json({ text }, { headers: { "cache-control": "public, max-age=60, s-maxage=60" } });
}
