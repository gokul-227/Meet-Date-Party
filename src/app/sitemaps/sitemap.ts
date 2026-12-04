// Split sitemaps (SEO), served at /sitemaps/sitemap/<id>.xml and listed by the index at /sitemap.xml.
// Only public, indexable pages: no adult content, no private/unlisted/draft events, no events that ended more
// than 30 days ago, and only cities that have upcoming events or venues (empty city pages are thin content).
// Each file is capped below Google's 50,000-URL limit; ids are fixed so no database is needed at build time.
import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { absUrl, SITEMAP_IDS } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

const MAX = 45000;

export async function generateSitemaps() {
  return SITEMAP_IDS.map((id) => ({ id }));
}

const publicEvent = () => ({
  visibility: "PUBLIC" as const,
  status: "PUBLISHED" as const,
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  OR: [
    { startsAt: { gte: new Date(Date.now() - 30 * 86400_000) } },
    { endsAt: { gte: new Date(Date.now() - 30 * 86400_000) } },
  ],
});

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const id = await props.id;
  try {
    if (id === "pages")
      return [
        { url: absUrl("/"), changeFrequency: "daily", priority: 1 },
        ...[
          "discover",
          "events",
          "nightlife",
          "venues",
          "communities",
          "cities",
        ].map((p) => ({
          url: absUrl("/" + p),
          changeFrequency: "daily" as const,
          priority: 0.8,
        })),
        ...["about", "creators", "terms", "privacy"].map((p) => ({
          url: absUrl("/" + p),
          changeFrequency: "monthly" as const,
          priority: 0.3,
        })),
      ];
    if (id === "cities") {
      const now = new Date();
      const rows = await db.city.findMany({
        where: {
          OR: [
            {
              events: {
                some: {
                  visibility: "PUBLIC",
                  status: "PUBLISHED",
                  isAdult: false,
                  startsAt: { gte: now },
                },
              },
            },
            { venues: { some: { status: "ACTIVE", adultOnly: false } } },
          ],
        },
        orderBy: { population: "desc" },
        take: MAX,
        select: { slug: true, updatedAt: true },
      });
      return rows.map((c) => ({
        url: absUrl(`/cities/${c.slug}`),
        lastModified: c.updatedAt,
        changeFrequency: "daily" as const,
        priority: 0.7,
      }));
    }
    if (id === "events") {
      const rows = await db.event.findMany({
        where: publicEvent(),
        orderBy: { startsAt: "desc" },
        take: MAX,
        select: { slug: true, updatedAt: true },
      });
      return rows.map((e) => ({
        url: absUrl(`/events/${e.slug}`),
        lastModified: e.updatedAt,
        changeFrequency: "daily" as const,
        priority: 0.6,
      }));
    }
    if (id === "venues") {
      const rows = await db.venue.findMany({
        where: { status: "ACTIVE", adultOnly: false },
        orderBy: { updatedAt: "desc" },
        take: MAX,
        select: { slug: true, updatedAt: true },
      });
      return rows.map((v) => ({
        url: absUrl(`/venues/${v.slug}`),
        lastModified: v.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.5,
      }));
    }
    if (id === "communities") {
      const rows = await db.community.findMany({
        where: { visibility: "PUBLIC", removed: false },
        orderBy: { updatedAt: "desc" },
        take: MAX,
        select: { slug: true, updatedAt: true },
      });
      return rows.map((c) => ({
        url: absUrl(`/communities/${c.slug}`),
        lastModified: c.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.4,
      }));
    }
  } catch {
    // Database unavailable: an empty sitemap is better than a 500 for crawlers.
  }
  return [];
}
