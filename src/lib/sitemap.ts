// Sitemap data (SEO). The index at /sitemap.xml lists one file per section chunk, served by
// src/app/sitemaps/sitemap/[file]/route.ts at /sitemaps/sitemap/<section>-<n>.xml. Events are segmented by city and
// start month instead: /sitemaps/sitemap/events_<city>_<yyyy-mm>_<n>.xml, so a file changes only when that city's
// month changes, and finished events disappear from it once the cleanup job deletes them. Each chunk holds at most
// SITEMAP_CHUNK URLs (10,000, well under the sitemaps.org limit of 50,000, so each file stays small and fast on
// Render free). Only public, indexable pages are listed: no adult content, no
// private/unlisted/draft events, no events that are over, and only cities with upcoming events or venues
// (empty city pages are thin content).
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { absUrl, cityEventFilter, cityMinEvents, isThinHub } from "@/lib/seo";
import { landingSitemapEntries, landingSitemapStats } from "@/lib/sitemap-landing";

export const SITEMAP_CHUNK = 10_000;
export const SITEMAP_SECTIONS = [
  "pages",
  "cities",
  "events",
  "venues",
  "communities",
  "guides",
  "organizers",
  "artists",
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

/** Public, non-adult events that have not ended yet. */
export const upcomingPublicEventWhere = (
  now = new Date(),
): Prisma.EventWhereInput => ({
  visibility: "PUBLIC",
  status: "PUBLISHED",
  description: { not: "" },
  title: { not: "" },
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  schedule: { effectiveEnd: { gt: now } },
  // Thin events (no venue and no address) are noindex, so they stay out of the sitemap too (seo.ts isThinEvent).
  AND: [{ OR: [{ venueId: { not: null } }, { venueName: { not: "" } }, { address: { not: "" } }] }],
});

/** Characters of description an event needs to be offered to search engines in a sitemap. */
export const SITEMAP_MIN_DESCRIPTION = 80;
/** Sitemap events: upcoming, at a named venue, with a description of useful length. */
export const sitemapEventWhere = (now = new Date()): Prisma.EventWhereInput => ({
  AND: [
    upcomingPublicEventWhere(now),
    { OR: [{ venueId: { not: null } }, { venueName: { not: "" } }] },
    { text: { descriptionLength: { gte: SITEMAP_MIN_DESCRIPTION } } },
  ],
});

async function cityEntries(now: Date): Promise<Entry[]> {
  const groups = await db.event.groupBy({
    by: ["cityId"], where: cityEventFilter(now),
    _count: { _all: true }, _max: { updatedAt: true },
  });
  const least = await cityMinEvents();
  const updates = new Map(groups.filter(g => !isThinHub(g._count._all, least)).map(g => [g.cityId, g._max.updatedAt]));
  const cities = await db.city.findMany({
    where: { id: { in: [...updates.keys()] } }, orderBy: { id: "asc" },
    select: { id: true, slug: true, updatedAt: true },
  });
  return cities.map(c => {
    const latest = updates.get(c.id);
    return { loc: `/cities/${c.slug}`, lastmod: latest && latest > c.updatedAt ? latest : c.updatedAt, changefreq: "daily", priority: 0.7 };
  });
}
// Sitemap venues: a real address and description, and at least one upcoming public event. Other venue pages stay
// reachable through lists and search.
export const venueWhere = (now = new Date()): Prisma.VenueWhereInput => ({
  status: "ACTIVE",
  adultOnly: false,
  name: { not: "" },
  address: { not: "" },
  description: { not: "" },
  events: { some: { visibility: "PUBLIC", status: "PUBLISHED", isAdult: false, schedule: { effectiveEnd: { gt: now } } } },
});
// Organizer and artist pages are indexed only while they have upcoming events (seo.ts: otherwise noindex).
const upcomingEventFilter = (now: Date): Prisma.EventWhereInput => ({
  visibility: "PUBLIC",
  status: "PUBLISHED",
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  schedule: { effectiveEnd: { gt: now } },
});
const organizerWhere = (now: Date): Prisma.OrganizerWhereInput => ({ name: { not: "" }, events: { some: upcomingEventFilter(now) } });
const artistWhere = (now: Date): Prisma.ArtistWhereInput => ({ name: { not: "" }, events: { some: { event: upcomingEventFilter(now) } } });

const communityWhere: Prisma.CommunityWhereInput = {
  visibility: "PUBLIC",
  removed: false,
};

const STATIC_PAGES: Entry[] = [
  { loc: "/", changefreq: "daily", priority: 1 },
  ...["discover", "events", "nightlife", "venues", "communities", "cities", "go-together", "dating"].map(
    (p) => ({
      loc: "/" + p,
      changefreq: "daily",
      priority: 0.8,
    }),
  ),
  ...["about", "contact", "impressum", "creators", "pricing", "terms", "privacy", "safety", "help", "support", "community-guidelines", "cookies", "accessibility"].map((p) => ({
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
    case "cities": {
      const entries = await cityEntries(now);
      return { count: entries.length, lastmod: entries.reduce<Date | null>((m, e) =>
        e.lastmod && (!m || e.lastmod > m) ? e.lastmod : m, null) };
    }
    case "events":
      return pick(
        await db.event.aggregate({
          where: sitemapEventWhere(now),
          _count: { _all: true },
          _max: { updatedAt: true },
        }),
      );
    case "venues":
      return pick(
        await db.venue.aggregate({
          where: venueWhere(now),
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
    case "organizers":
      return pick(await db.organizer.aggregate({ where: organizerWhere(now), _count: { _all: true }, _max: { updatedAt: true } }));
    case "artists":
      return pick(await db.artist.aggregate({ where: artistWhere(now), _count: { _all: true }, _max: { updatedAt: true } }));
  }
}

const monthKey = (d: Date) => d.toISOString().slice(0, 7);
/** Event sitemap segments: one per city and start month (UTC), each split into SITEMAP_CHUNK-sized files. */
export async function eventSegments(now = new Date()) {
  const segs = new Map<string, { city: string; month: string; count: number; lastmod: Date }>();
  let after = "";
  const batchSize = 2000;
  for (;;) {
    const rows = await db.event.findMany({
      where: { ...sitemapEventWhere(now), id: { gt: after } },
      select: { id: true, startsAt: true, updatedAt: true, city: { select: { slug: true } } },
      orderBy: { id: "asc" }, take: batchSize,
    });
    for (const r of rows) {
      const key = `${r.city.slug}_${monthKey(r.startsAt)}`;
      const s = segs.get(key);
      if (!s) segs.set(key, { city: r.city.slug, month: monthKey(r.startsAt), count: 1, lastmod: r.updatedAt });
      else {
        s.count++;
        if (r.updatedAt > s.lastmod) s.lastmod = r.updatedAt;
      }
    }
    if (rows.length < batchSize) break;
    after = rows[rows.length - 1].id;
  }
  return [...segs.values()].sort((a, b) => a.city.localeCompare(b.city) || a.month.localeCompare(b.month));
}
export const eventSegmentFile = (city: string, month: string, n: number) => `events_${city}_${month}_${n}`;

/** Parse "events_berlin-de_2026-12_0" into a city slug, a UTC month and a chunk index. */
export function parseEventSegment(file: string): { city: string; month: string; chunk: number } | null {
  const m = /^events_([a-z0-9-]{1,120})_(\d{4}-(?:0[1-9]|1[0-2]))_(\d{1,4})(?:\.xml)?$/.exec(file);
  return m ? { city: m[1], month: m[2], chunk: Number(m[3]) } : null;
}

const eventEntry = (e: { slug: string; updatedAt: Date; imageUrl: string }): Entry => ({
  loc: `/events/${e.slug}`,
  lastmod: e.updatedAt,
  changefreq: "daily",
  priority: 0.6,
  image: httpsUrl(e.imageUrl) ?? absUrl(`/og/event/${e.slug}`),
});

/** The entries of one city/month event file. */
export async function eventSegmentEntries(city: string, month: string, chunk: number, now = new Date()) {
  const start = new Date(`${month}-01T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return [];
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const rows = await db.event.findMany({
    where: { AND: [sitemapEventWhere(now), { city: { slug: city }, startsAt: { gte: start, lt: end } }] },
    orderBy: { id: "asc" },
    skip: chunk * SITEMAP_CHUNK,
    take: SITEMAP_CHUNK,
    select: { slug: true, updatedAt: true, imageUrl: true },
  });
  return rows.map(eventEntry);
}

/** Every sitemap file the index lists: one per section chunk (at least one per section). */
export async function sitemapFiles(now = new Date()) {
  const stats = await Promise.all(
    SITEMAP_SECTIONS.map((s) => sectionStats(s, now)),
  );
  const segments = await eventSegments(now);
  return SITEMAP_SECTIONS.flatMap((section, i) => {
    // Empty sections are left out: Search Console flags empty sitemaps.
    if (stats[i].count === 0) return [];
    if (section === "events")
      return segments.flatMap((s) =>
        Array.from({ length: Math.ceil(s.count / SITEMAP_CHUNK) }, (_, n) => ({
          name: eventSegmentFile(s.city, s.month, n),
          lastmod: s.lastmod,
        })),
      );
    const chunks = Math.ceil(stats[i].count / SITEMAP_CHUNK);
    const lastmod = stats[i].lastmod;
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
      return (await cityEntries(now)).slice(page.skip, page.skip + page.take);
    case "events":
      // Legacy id-ordered chunks (events-0 …): no longer listed in the index, still served for crawlers that
      // remember them.
      return (
        await db.event.findMany({
          where: sitemapEventWhere(now),
          ...page,
          select: { slug: true, updatedAt: true, imageUrl: true },
        })
      ).map(eventEntry);
    case "organizers":
      return (await db.organizer.findMany({ where: organizerWhere(now), ...page, ...sel })).map((o) => ({
        loc: `/organizers/${o.slug}`,
        lastmod: o.updatedAt,
        changefreq: "weekly",
        priority: 0.4,
      }));
    case "artists":
      return (await db.artist.findMany({ where: artistWhere(now), ...page, ...sel })).map((a) => ({
        loc: `/artists/${a.slug}`,
        lastmod: a.updatedAt,
        changefreq: "weekly",
        priority: 0.4,
      }));
    case "venues":
      return (
        await db.venue.findMany({ where: venueWhere(now), ...page, select: { slug: true, updatedAt: true, imageUrl: true } })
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

/** The entries of one file listed by the index (either naming scheme); used by scripts/indexnow-submit.ts. */
export async function sitemapFileEntries(name: string, now = new Date()) {
  const seg = parseEventSegment(name);
  if (seg) return eventSegmentEntries(seg.city, seg.month, seg.chunk, now);
  const p = parseSitemapFile(name);
  return p ? sectionEntries(p.section, p.chunk, now) : [];
}

/** The entries (relative loc) of one sitemap chunk. */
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
