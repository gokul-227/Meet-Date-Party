// Sitemap data (SEO). The index at /sitemap.xml lists one file per section chunk, served by
// src/app/sitemaps/sitemap/[file]/route.ts at /sitemaps/sitemap/<section>-<n>.xml. Each chunk holds at most
// SITEMAP_CHUNK URLs (10,000, well under the sitemaps.org limit of 50,000, so each file stays small and fast on
// Render free). Only public, indexable pages are listed: no adult content, no
// private/unlisted/draft events, no events that are over, and only cities with upcoming events or venues
// (empty city pages are thin content).
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { absUrl } from "@/lib/seo";
import { landingSitemapEntries, landingSitemapStats } from "@/lib/sitemap-landing";

export const SITEMAP_CHUNK = 10_000;
export const SITEMAP_SECTIONS = [
  "pages",
  "cities",
  "events",
  "venues",
  "communities",
  "guides",
] as const;
export type SitemapSection = (typeof SITEMAP_SECTIONS)[number];

type Entry = {
  loc: string;
  lastmod?: Date;
  changefreq?: string;
  priority?: number;
  /** Absolute https image URL for the image sitemap extension. */
  image?: string;
};
const httpsUrl = (u: string | null | undefined) => (u && /^https:\/\//i.test(u) ? u : undefined);

/** Public, non-adult events that have not ended yet (an event without an end time is over once it starts). */
export const upcomingPublicEventWhere = (
  now = new Date(),
): Prisma.EventWhereInput => ({
  visibility: "PUBLIC",
  status: { in: ["PUBLISHED", "CANCELED"] },
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }],
  // Thin events (no venue and no address) are noindex, so they stay out of the sitemap too (seo.ts isThinEvent).
  AND: [{ OR: [{ venueId: { not: null } }, { venueName: { not: "" } }, { address: { not: "" } }] }],
});

const cityWhere = (now: Date): Prisma.CityWhereInput => ({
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
});
// Thin venues (no name, or neither an address nor upcoming events) are noindex: left out (seo.ts isThinVenue).
const venueWhere = (): Prisma.VenueWhereInput => ({
  status: "ACTIVE",
  adultOnly: false,
  name: { not: "" },
  OR: [
    { address: { not: "" } },
    { events: { some: { visibility: "PUBLIC", status: "PUBLISHED", isAdult: false, startsAt: { gte: new Date() } } } },
  ],
});
const communityWhere: Prisma.CommunityWhereInput = {
  visibility: "PUBLIC",
  removed: false,
};

const STATIC_PAGES: Entry[] = [
  { loc: "/", changefreq: "daily", priority: 1 },
  ...["discover", "events", "nightlife", "venues", "communities", "cities"].map(
    (p) => ({
      loc: "/" + p,
      changefreq: "daily",
      priority: 0.8,
    }),
  ),
  ...["about", "creators", "terms", "privacy"].map((p) => ({
    loc: "/" + p,
    changefreq: "monthly",
    priority: 0.3,
  })),
];

async function sectionStats(
  section: SitemapSection,
  now: Date,
): Promise<{ count: number; lastmod: Date | null }> {
  const pick = (r: {
    _count: { _all: number };
    _max: { updatedAt: Date | null };
  }) => ({
    count: r._count._all,
    lastmod: r._max.updatedAt,
  });
  switch (section) {
    case "pages":
      return { count: STATIC_PAGES.length, lastmod: null };
    case "cities":
      return pick(
        await db.city.aggregate({
          where: cityWhere(now),
          _count: { _all: true },
          _max: { updatedAt: true },
        }),
      );
    case "events":
      return pick(
        await db.event.aggregate({
          where: upcomingPublicEventWhere(now),
          _count: { _all: true },
          _max: { updatedAt: true },
        }),
      );
    case "venues":
      return pick(
        await db.venue.aggregate({
          where: venueWhere(),
          _count: { _all: true },
          _max: { updatedAt: true },
        }),
      );
    case "communities":
      return pick(
        await db.community.aggregate({
          where: communityWhere,
          _count: { _all: true },
          _max: { updatedAt: true },
        }),
      );
    case "guides":
      return landingSitemapStats();
  }
}

/** Every sitemap file the index lists: one per section chunk (at least one per section). */
export async function sitemapFiles(now = new Date()) {
  const stats = await Promise.all(
    SITEMAP_SECTIONS.map((s) => sectionStats(s, now)),
  );
  // Finished events are deleted daily, which changes the events and cities files without bumping any
  // updatedAt, so their lastmod is never older than the start of the current UTC day.
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return SITEMAP_SECTIONS.flatMap((section, i) => {
    // Empty sections are left out: Search Console flags empty sitemaps.
    if (stats[i].count === 0) return [];
    const chunks = Math.ceil(stats[i].count / SITEMAP_CHUNK);
    let lastmod = stats[i].lastmod;
    if (section === "events" || section === "cities")
      lastmod = lastmod && lastmod > today ? lastmod : today;
    return Array.from({ length: chunks }, (_, n) => ({
      name: `${section}-${n}`,
      lastmod,
    }));
  });
}

/** Parse "events-2" (or the legacy "events") into a section and chunk index. */
export function parseSitemapFile(
  file: string,
): { section: SitemapSection; chunk: number } | null {
  const m = /^([a-z]+)(?:-(\d{1,4}))?(?:\.xml)?$/.exec(file);
  if (!m || !(SITEMAP_SECTIONS as readonly string[]).includes(m[1]))
    return null;
  return { section: m[1] as SitemapSection, chunk: m[2] ? Number(m[2]) : 0 };
}

async function sectionEntries(
  section: SitemapSection,
  chunk: number,
  now: Date,
): Promise<Entry[]> {
  const page = {
    orderBy: { id: "asc" as const },
    skip: chunk * SITEMAP_CHUNK,
    take: SITEMAP_CHUNK,
  };
  const sel = { select: { slug: true, updatedAt: true } };
  switch (section) {
    case "pages":
      return chunk === 0 ? STATIC_PAGES : [];
    case "cities":
      return (
        await db.city.findMany({ where: cityWhere(now), ...page, ...sel })
      ).map((c) => ({
        loc: `/cities/${c.slug}`,
        lastmod: c.updatedAt,
        changefreq: "daily",
        priority: 0.7,
      }));
    case "events":
      return (
        await db.event.findMany({
          where: upcomingPublicEventWhere(now),
          ...page,
          select: { slug: true, updatedAt: true, imageUrl: true },
        })
      ).map((e) => ({
        loc: `/events/${e.slug}`,
        lastmod: e.updatedAt,
        changefreq: "daily",
        priority: 0.6,
        image: httpsUrl(e.imageUrl) ?? absUrl(`/og/event/${e.slug}`),
      }));
    case "venues":
      return (
        await db.venue.findMany({ where: venueWhere(), ...page, select: { slug: true, updatedAt: true, imageUrl: true } })
      ).map((v) => ({
        loc: `/venues/${v.slug}`,
        lastmod: v.updatedAt,
        changefreq: "weekly",
        priority: 0.5,
        image: httpsUrl(v.imageUrl),
      }));
    case "communities":
      return (
        await db.community.findMany({ where: communityWhere, ...page, ...sel })
      ).map((c) => ({
        loc: `/communities/${c.slug}`,
        lastmod: c.updatedAt,
        changefreq: "weekly",
        priority: 0.4,
      }));
    case "guides":
      return landingSitemapEntries(chunk * SITEMAP_CHUNK, SITEMAP_CHUNK);
  }
}

const xmlEscape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );

export function urlsetXml(entries: Entry[]) {
  const rows = entries.map(
    (e) =>
      `<url><loc>${xmlEscape(absUrl(e.loc))}</loc>` +
      (e.lastmod ? `<lastmod>${e.lastmod.toISOString()}</lastmod>` : "") +
      (e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : "") +
      (e.priority != null ? `<priority>${e.priority}</priority>` : "") +
      (e.image ? `<image:image><image:loc>${xmlEscape(e.image)}</image:loc></image:image>` : "") +
      `</url>`,
  );
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    rows.join("\n") +
    "\n</urlset>\n"
  );
}

/** Index of sitemap files. A file without a known lastmod (static pages) gets none, rather than "now". */
export function sitemapIndexXml(files: { name: string; lastmod: Date | null }[]) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    files
      .map(
        (f) =>
          `  <sitemap><loc>${xmlEscape(absUrl(`/sitemaps/sitemap/${f.name}.xml`))}</loc>${f.lastmod ? `<lastmod>${f.lastmod.toISOString()}</lastmod>` : ""}</sitemap>`,
      )
      .join("\n") +
    "\n</sitemapindex>\n"
  );
}

/** The entries (relative loc) of one sitemap chunk; used by scripts/indexnow-submit.ts. */
export const sitemapChunkEntries = (
  section: SitemapSection,
  chunk: number,
  now = new Date(),
) => sectionEntries(section, chunk, now);

export async function sitemapChunkXml(
  section: SitemapSection,
  chunk: number,
  now = new Date(),
) {
  return urlsetXml(await sectionEntries(section, chunk, now));
}

export const SITEMAP_HEADERS = {
  "content-type": "application/xml; charset=utf-8",
  "cache-control":
    "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
};
