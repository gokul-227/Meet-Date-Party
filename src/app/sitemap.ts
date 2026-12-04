// Public sitemap (PART 9 SEO). Lists indexable city pages, upcoming public published events (max 5000),
// active venues and public communities. Admin, API and private routes are excluded (see robots.ts).
import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { seoCities } from "@/lib/discovery/handlers/admin";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

const base = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const root = base();
  try {
    const [cities, events, venues, communities] = await Promise.all([
      seoCities(1),
      db.event.findMany({
        where: { visibility: "PUBLIC", status: "PUBLISHED", startsAt: { gte: new Date() }, isAdult: false },
        orderBy: { startsAt: "asc" },
        take: 5000,
        select: { slug: true, updatedAt: true },
      }),
      db.venue.findMany({ where: { status: "ACTIVE", adultOnly: false }, orderBy: { updatedAt: "desc" }, take: 20000, select: { slug: true, updatedAt: true } }),
      db.community.findMany({ where: { visibility: "PUBLIC", removed: false }, orderBy: { updatedAt: "desc" }, take: 5000, select: { slug: true, updatedAt: true } }),
    ]);
    return [
      { url: `${root}/`, changeFrequency: "daily", priority: 1 },
      ...["discover", "events", "nightlife", "venues", "communities"].map((p) => ({ url: `${root}/${p}`, changeFrequency: "daily" as const, priority: 0.8 })),
      ...cities.filter((c) => c.indexable).map((c) => ({ url: `${root}${c.path}`, changeFrequency: "daily" as const, priority: 0.7 })),
      ...events.map((e) => ({ url: `${root}/events/${e.slug}`, lastModified: e.updatedAt, changeFrequency: "daily" as const, priority: 0.6 })),
      ...venues.map((v) => ({ url: `${root}/venues/${v.slug}`, lastModified: v.updatedAt, changeFrequency: "weekly" as const, priority: 0.5 })),
      ...communities.map((c) => ({ url: `${root}/communities/${c.slug}`, lastModified: c.updatedAt, changeFrequency: "weekly" as const, priority: 0.4 })),
    ];
  } catch {
    return [{ url: `${root}/`, changeFrequency: "daily", priority: 1 }];
  }
}
