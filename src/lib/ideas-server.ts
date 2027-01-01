// Server data for /ideas (src/app/ideas). Reads only public, published, non-adult listings: never people.
// Catalogue, matching and thresholds: src/lib/ideas.ts.
import { cache } from "react";
import { db } from "@/lib/db";
import { buildIdeas, EXCLUDED_CATEGORIES, IDEA_DAYS, ideaCityStats, VENUE_KINDS, type IdeaCityCounts, type IdeaVenue } from "@/lib/ideas";
import { tidyName } from "@/lib/seo-descriptions";
import { loadLandingCity, windows, type LandingCity } from "@/lib/things-to-do-server";
import { memoPublic } from "@/lib/ttl-cache";

const DAY = 86_400_000;

async function cityEvents(cityId: string, now: Date) {
  const rows = await db.event.findMany({
    where: {
      cityId,
      visibility: "PUBLIC",
      status: "PUBLISHED",
      isAdult: false,
      category: { notIn: EXCLUDED_CATEGORIES },
      NOT: { venue: { adultOnly: true } },
      startsAt: { lt: new Date(now.getTime() + IDEA_DAYS * DAY) },
      schedule: { effectiveEnd: { gt: now } },
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take: 800,
    select: {
      id: true, slug: true, title: true, category: true, startsAt: true, endsAt: true, timezone: true, venueName: true,
      isFree: true, priceMinCents: true, currency: true, venue: { select: { name: true } },
    },
  });
  const all = rows.map(({ venue, venueName, ...e }) => ({ ...e, place: tidyName(venue?.name || venueName || "") }));
  // Events with a start time ahead come first; long-running ones (exhibitions) follow.
  return [...all.filter((e) => e.startsAt >= now), ...all.filter((e) => e.startsAt < now)];
}

/** The best described places per category: rated first, then those with a website and opening hours. */
async function cityVenues(cityId: string): Promise<IdeaVenue[]> {
  const rows = await db.$queryRaw<(IdeaVenue & { rn: bigint })[]>`
    SELECT "id", "slug", "name", "category"::text AS category, "address", "priceLevel" FROM (
      SELECT v.*, row_number() OVER (
        PARTITION BY v."category"
        ORDER BY v."ratingCount" DESC, (v."website" <> '') DESC, (v."openingHours" <> '') DESC, v."name", v."id"
      ) AS rn
      FROM "Venue" v
      WHERE v."cityId" = ${cityId} AND v."status" = 'ACTIVE' AND v."adultOnly" = false
        AND v."name" <> '' AND v."address" <> '' AND v."category"::text = ANY(${[...VENUE_KINDS]}::text[])
    ) ranked WHERE rn <= 4 ORDER BY category, rn`;
  return rows.map((v) => ({ id: v.id, slug: v.slug, name: tidyName(v.name), category: v.category, address: v.address, priceLevel: v.priceLevel }));
}

const loadBySlug = memoPublic(async (slug: string) => {
  const city = await loadLandingCity(slug);
  if (!city) return null;
  const w = windows(city.timezone);
  const [events, venues] = await Promise.all([cityEvents(city.id, w.now), cityVenues(city.id)]);
  return { city, ideas: buildIdeas(events, venues, w) };
}, 120_000);
/** City and matched ideas, or null for an unknown city. */
export const loadCityIdeas = cache(loadBySlug);

export type IdeaCity = { slug: string; name: string; countryCode: string; events: number; venues: number; ideas: number; ready: boolean };
type Row = { slug: string; name: string; cc: string; kind: "event" | "venue"; category: string; n: bigint; free: bigint };

// Counts per city and category in one query; the single source for "does this city have enough data" (page robots tag,
// sitemap, hub and internal links). Cached in memory for 10 minutes.
let memo: { at: number; data: Promise<Map<string, IdeaCity>> } | null = null;
async function queryCities() {
  const rows = await db.$queryRaw<Row[]>`
    SELECT c."slug", c."name", c."countryCode" AS cc, x.kind, x.category, x.n, x.free FROM (
      SELECT e."cityId", 'event' AS kind, e."category", count(*) AS n, count(*) FILTER (WHERE e."isFree") AS free
      FROM "Event" e JOIN "EventSchedule" es ON es.id = e.id LEFT JOIN "Venue" v ON v."id" = e."venueId"
      WHERE e."visibility" = 'PUBLIC' AND e."status" = 'PUBLISHED' AND e."isAdult" = false AND coalesce(v."adultOnly", false) = false
        AND es."effectiveEnd" > (now() AT TIME ZONE 'UTC') AND e."startsAt" < now() + ${IDEA_DAYS} * interval '1 day'
        AND NOT (e."category" = ANY(${EXCLUDED_CATEGORIES as string[]}::text[]))
      GROUP BY 1, 3
      UNION ALL
      SELECT v."cityId", 'venue', v."category"::text, count(*), 0 FROM "Venue" v
      WHERE v."status" = 'ACTIVE' AND v."adultOnly" = false AND v."name" <> '' AND v."address" <> ''
        AND v."category"::text = ANY(${[...VENUE_KINDS]}::text[])
      GROUP BY 1, 3
    ) x JOIN "City" c ON c."id" = x."cityId"`;
  const raw = new Map<string, IdeaCityCounts & { name: string; countryCode: string }>();
  for (const r of rows) {
    let c = raw.get(r.slug);
    if (!c) raw.set(r.slug, (c = { name: r.name, countryCode: r.cc, events: {}, venues: {}, free: 0 }));
    c[r.kind === "event" ? "events" : "venues"][r.category] = Number(r.n);
    c.free += Number(r.free);
  }
  return new Map([...raw].map(([slug, c]) => [slug, { slug, name: c.name, countryCode: c.countryCode, ...ideaCityStats(c) }]));
}
export function ideaCityMap() {
  if (!memo || Date.now() - memo.at > 10 * 60_000) {
    const data = queryCities();
    memo = { at: Date.now(), data };
    data.catch(() => {
      memo = null;
    });
  }
  return memo.data;
}
/** Cities with enough real listings for an indexable ideas page, busiest first. */
export const readyIdeaCities = async () => [...(await ideaCityMap()).values()].filter((c) => c.ready).sort((a, b) => b.events - a.events || a.name.localeCompare(b.name));

/** Nearest cities that have an ideas page of their own. */
export async function nearbyIdeaCities(city: Pick<LandingCity, "slug" | "lat" | "lng">, limit = 8) {
  const ready = (await readyIdeaCities()).filter((c) => c.slug !== city.slug);
  const pos = await db.city.findMany({ where: { slug: { in: ready.map((c) => c.slug) } }, select: { slug: true, lat: true, lng: true } });
  const at = new Map(pos.map((p) => [p.slug, p]));
  const dist = (slug: string) => {
    const p = at.get(slug);
    return p ? (p.lat - city.lat) ** 2 + ((p.lng - city.lng) * Math.cos((city.lat * Math.PI) / 180)) ** 2 : Infinity;
  };
  return ready.sort((a, b) => dist(a.slug) - dist(b.slug)).slice(0, limit);
}

/** Sitemap entries: the hub (only with at least one city) and every ready city. */
export async function ideaSitemapEntries() {
  const cities = await readyIdeaCities();
  if (!cities.length) return [];
  return [
    { loc: "/ideas", changefreq: "daily", priority: 0.8 },
    ...cities.map((c) => ({ loc: `/ideas/${c.slug}`, changefreq: "daily", priority: 0.7 })),
  ];
}
