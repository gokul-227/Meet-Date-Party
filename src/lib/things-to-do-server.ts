import { rankedEvents } from "@/lib/event-order";
// Server data for the "things to do" landing pages (src/app/things-to-do). Only public listing fields of public,
// published, non-adult upcoming events are read: never people. Topics and limits: src/lib/things-to-do.ts.
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { resolveCitySlug } from "@/lib/discovery/handlers/geo";
import { HUB_MIN_ITEMS, INDEX_MIN_ITEMS, MIN_ITEMS, TONIGHT, TOPICS, WEEKEND, isPseudoTopic, topicBySlug, type Topic } from "@/lib/things-to-do";
import { TtlCache } from "@/lib/ttl-cache";

const DAY = 86_400_000;
/** City pages cover the next 7 days; topic pages the next 30 (topics are thinner). */
export const CITY_DAYS = 7;
export const TOPIC_DAYS = 30;

// ── time zones ──
function zoneParts(d: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    y: +p.year,
    m: +p.month,
    d: +p.day,
    h: +p.hour,
    min: +p.minute,
    s: +p.second,
    dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday),
  };
}
const safeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
};
/** The instant of local midnight at the start of the given local calendar day (y, m, d may overflow). */
function zonedMidnight(y: number, m: number, d: number, tz: string) {
  const guess = Date.UTC(y, m - 1, d);
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const p = zoneParts(new Date(t), tz);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    t = guess - (shown - t);
  }
  return new Date(t);
}

function zonedAt(y: number, m: number, d: number, hour: number, minute: number, tz: string) {
  const midnight = zonedMidnight(y, m, d, tz);
  let t = midnight.getTime() + hour * 3_600_000 + minute * 60_000;
  for (let i = 0; i < 2; i++) {
    const p = zoneParts(new Date(t), tz);
    const target = Date.UTC(y, m - 1, d, hour, minute);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    t += target - shown;
  }
  return new Date(t);
}

export type Windows = { now: Date; todayStart: Date; todayEnd: Date; weekendStart: Date; weekendEnd: Date; weekEnd: Date; monthEnd: Date };
/** Today, the coming (or current) weekend, and the 7- and 30-day horizons, in the city's local time. */
export function windows(timeZone: string, now = new Date()): Windows {
  const tz = safeZone(timeZone);
  const p = zoneParts(now, tz);
  const todayEnd = zonedMidnight(p.y, p.m, p.d + 1, tz);
  // Weekend window: Friday 17:00 to Monday 00:00 local.
  const toFri = (5 - p.dow + 7) % 7;
  const friOffset = p.dow >= 5 ? -(p.dow - 5) : p.dow === 0 ? -2 : toFri;
  const start = zonedAt(p.y, p.m, p.d + friOffset, 17, 0, tz);
  const end = zonedMidnight(p.y, p.m, p.d + friOffset + 3, tz);
  const weekendStart = new Date(Math.max(now.getTime(), start.getTime()));
  const weekendEnd = end;
  return {
    now,
    todayStart: zonedMidnight(p.y, p.m, p.d, tz),
    todayEnd,
    weekendStart,
    weekendEnd,
    weekEnd: new Date(now.getTime() + CITY_DAYS * DAY),
    monthEnd: new Date(now.getTime() + TOPIC_DAYS * DAY),
  };
}

// ── queries ──
const baseWhere = (now: Date): Prisma.EventWhereInput => ({
  visibility: "PUBLIC",
  status: "PUBLISHED",
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  schedule: { effectiveEnd: { gt: now } },
});
const topicWhere = (t: Topic): Prisma.EventWhereInput => ({
  ...(t.free ? { isFree: true } : {}),
  ...(t.categories ? { category: { in: t.categories } } : {}),
  ...(t.titleWords ? { AND: [{ OR: t.titleWords.map((w) => ({ title: { contains: w, mode: "insensitive" as const } })) }] } : {}),
});

export const loadLandingCity = cache(async (input: string) => {
  const slug = await resolveCitySlug(input);
  if (!slug) return null;
  return db.city.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, countryCode: true, timezone: true, lat: true, lng: true, imageUrl: true, imageCredit: true, country: { select: { name: true } } },
  });
});
export type LandingCity = NonNullable<Awaited<ReturnType<typeof loadLandingCity>>>;

export type LandingEvent = {
  tags?: string[]; sourceKey?: string | null;
  slug: string;
  title: string;
  category: string;
  startsAt: Date;
  endsAt: Date | null;
  timezone: string;
  venueName: string;
  imageUrl: string;
  isFree: boolean;
  venue: { name: string } | null;
};

/**
 * Upcoming events for a city page (topic = null), a topic page, "tonight"/"this-weekend", or a topic × timeframe hub
 * (topic = "concerts", when = "this-weekend").
 */
export const loadLandingEvents = cache((citySlug: string, topic: string | null, when: string | null = null): Promise<LandingEvent[]> =>
  // Public and the same for every visitor of a city. Shared for 3 minutes, because ranking hundreds of events on
  // every view of the home page kept the database busy. Tests and development always read fresh.
  process.env.NODE_ENV === "production"
    ? landingEvents.get(JSON.stringify([citySlug, topic, when]), () => queryLandingEvents(citySlug, topic, when))
    : queryLandingEvents(citySlug, topic, when));
const landingEvents = new TtlCache<LandingEvent[]>(180_000, 200);

async function queryLandingEvents(citySlug: string, topic: string | null, when: string | null): Promise<LandingEvent[]> {
  const city = await loadLandingCity(citySlug);
  if (!city) return [];
  const w = windows(city.timezone);
  const t = topic && !isPseudoTopic(topic) ? topicBySlug(topic) : null;
  const span = when ?? (isPseudoTopic(topic) ? topic : null);
  const end = span === TONIGHT ? w.todayEnd : span === WEEKEND ? w.weekendEnd : t ? w.monthEnd : w.weekEnd;
  const start = span === TONIGHT ? { gte: w.todayStart } : span === WEEKEND ? { gte: w.weekendStart } : {};
  return (await rankedEvents(400, undefined, (filter, take) => db.event.findMany({
    where: { AND: [filter, baseWhere(w.now), { cityId: city.id, startsAt: { lt: end, ...start } }, t ? topicWhere(t) : {}] },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take,
    select: {
      id: true, slug: true, tags: true, sourceKey: true,
      title: true,
      category: true,
      startsAt: true,
      endsAt: true,
      timezone: true,
      venueName: true,
      imageUrl: true,
      isFree: true,
      venue: { select: { name: true } },
    },
  }))).items;
}

export type CityCounts = {
  slug: string;
  name: string;
  countryCode: string;
  /** Events in the next 7 days (city page). */
  week: number;
  /** Events starting today, local time ("tonight" page). */
  today: number;
  /** Events from Friday 17:00 through Sunday 23:59 local time ("this weekend" page). */
  weekend: number;
  /** Events per topic in the next 30 days (topic pages). */
  topics: Record<string, number>;
  /** Events per topic today / this weekend (Friday 17:00 through Sunday 23:59 local). */
  topicsToday: Record<string, number>;
  topicsWeekend: Record<string, number>;
  updatedAt: Date;
};

type Row = { slug: string; name: string; cc: string; category: string; free: boolean; tw: string[]; week: bigint; today: bigint; weekend: bigint; month: bigint; updated: Date };

// Counts for every city and topic in one query (sitemap, hub and cross-links). Cached in memory for 10 minutes.
let memo: { at: number; data: Promise<Map<string, CityCounts>> } | null = null;
async function queryCounts(): Promise<Map<string, CityCounts>> {
  const words = [...new Set(TOPICS.flatMap((t) => t.titleWords ?? []))];
  const patterns = words.map((w) => `%${w.replace(/[%_\\]/g, "\\$&")}%`);
  // tw = the title words this event's title contains (so title-filtered topics can be counted in JS).
  const rows = await db.$queryRaw<Row[]>`
    SELECT c."slug", c."name", c."countryCode" AS cc, e."category", e."isFree" AS free,
      ARRAY(SELECT w FROM unnest(${words}::text[]) WITH ORDINALITY AS u(w, i)
            WHERE e."title" ILIKE (${patterns}::text[])[i]) AS tw,
      count(*) FILTER (WHERE e."startsAt" < now() + interval '7 days') AS week,
      count(*) FILTER (WHERE ((e."startsAt" AT TIME ZONE 'UTC') AT TIME ZONE c."timezone")::date = (now() AT TIME ZONE c."timezone")::date) AS today,
      count(*) FILTER (WHERE ((e."startsAt" AT TIME ZONE 'UTC') AT TIME ZONE c."timezone") >= GREATEST(
        now() AT TIME ZONE c."timezone",
        date_trunc('day', now() AT TIME ZONE c."timezone")
          + (5 - extract(isodow FROM now() AT TIME ZONE c."timezone")::int) * interval '1 day' + interval '17 hours')
        AND ((e."startsAt" AT TIME ZONE 'UTC') AT TIME ZONE c."timezone") < date_trunc('day', now() AT TIME ZONE c."timezone")
          + (8 - extract(isodow FROM now() AT TIME ZONE c."timezone")::int) * interval '1 day') AS weekend,
      count(*) AS month,
      max(e."updatedAt") AS updated
    FROM "Event" e
    JOIN "EventSchedule" schedule ON schedule.id = e.id
    JOIN "City" c ON c."id" = e."cityId"
    LEFT JOIN "Venue" v ON v."id" = e."venueId"
    WHERE e."visibility" = 'PUBLIC' AND e."status" = 'PUBLISHED' AND e."isAdult" = false
      AND coalesce(v."adultOnly", false) = false
      AND schedule."effectiveEnd" > (now() AT TIME ZONE 'UTC')
      AND e."startsAt" < now() + interval '30 days'
    GROUP BY 1, 2, 3, 4, 5, 6`;
  const out = new Map<string, CityCounts>();
  for (const r of rows) {
    let c = out.get(r.slug);
    if (!c) out.set(r.slug, (c = { slug: r.slug, name: r.name, countryCode: r.cc, week: 0, today: 0, weekend: 0, topics: {}, topicsToday: {}, topicsWeekend: {}, updatedAt: r.updated }));
    c.week += Number(r.week);
    c.today += Number(r.today);
    c.weekend += Number(r.weekend);
    if (r.updated > c.updatedAt) c.updatedAt = r.updated;
    for (const t of TOPICS) {
      if (t.categories && !t.categories.includes(r.category as never)) continue;
      if (t.titleWords && !t.titleWords.some((w) => r.tw.includes(w))) continue;
      if (t.free && !r.free) continue;
      c.topics[t.slug] = (c.topics[t.slug] ?? 0) + Number(r.month);
      c.topicsToday[t.slug] = (c.topicsToday[t.slug] ?? 0) + Number(r.today);
      c.topicsWeekend[t.slug] = (c.topicsWeekend[t.slug] ?? 0) + Number(r.weekend);
    }
  }
  return out;
}
export function landingCounts(): Promise<Map<string, CityCounts>> {
  if (!memo || Date.now() - memo.at > 10 * 60_000) {
    const data = queryCounts();
    memo = { at: Date.now(), data };
    data.catch(() => {
      memo = null;
    });
  }
  return memo.data;
}

/** Count for a landing page (city, pseudo-topic, topic, or topic × timeframe hub) from the cached counts. */
export function landingCount(c: CityCounts | undefined, topic: string | null, when: string | null = null) {
  if (!c) return 0;
  if (topic && when) return (when === TONIGHT ? c.topicsToday : c.topicsWeekend)[topic] ?? 0;
  return topic === TONIGHT ? c.today : topic === WEEKEND ? c.weekend : topic ? (c.topics[topic] ?? 0) : c.week;
}

/** Topic × timeframe hubs of a city that have at least HUB_MIN_ITEMS events, busiest first. */
export function cityHubs(c: CityCounts | undefined) {
  if (!c) return [];
  return TOPICS.flatMap((t) =>
    [TONIGHT, WEEKEND].map((when) => ({ topic: t, when, count: landingCount(c, t.slug, when) })),
  )
    .filter((h) => h.count >= HUB_MIN_ITEMS)
    .sort((a, b) => b.count - a.count);
}

/**
 * Every indexable landing page: city pages, "tonight"/"this weekend" and topic pages with at least INDEX_MIN_ITEMS items,
 * and topic × timeframe hubs with at least HUB_MIN_ITEMS.
 */
export async function landingPages() {
  const counts = await landingCounts();
  const pages: { path: string; city: string; country: string; hub?: boolean; topic: string | null; count: number; lastmod: Date }[] = [];
  for (const c of [...counts.values()].sort((a, b) => b.week - a.week)) {
    if (c.week >= INDEX_MIN_ITEMS) pages.push({ path: `/things-to-do/${c.slug}`, city: c.slug, country: c.countryCode, topic: null, count: c.week, lastmod: c.updatedAt });
    if (c.today >= INDEX_MIN_ITEMS) pages.push({ path: `/things-to-do/${c.slug}/${TONIGHT}`, city: c.slug, country: c.countryCode, topic: TONIGHT, count: c.today, lastmod: c.updatedAt });
    if (c.weekend >= INDEX_MIN_ITEMS) pages.push({ path: `/things-to-do/${c.slug}/${WEEKEND}`, city: c.slug, country: c.countryCode, topic: WEEKEND, count: c.weekend, lastmod: c.updatedAt });
    for (const t of TOPICS) {
      const n = c.topics[t.slug] ?? 0;
      if (n >= INDEX_MIN_ITEMS) pages.push({ path: `/things-to-do/${c.slug}/${t.slug}`, city: c.slug, country: c.countryCode, topic: t.slug, count: n, lastmod: c.updatedAt });
    }
    for (const h of cityHubs(c))
      pages.push({ path: `/things-to-do/${c.slug}/${h.topic.slug}/${h.when}`, city: c.slug, country: c.countryCode, hub: true, topic: h.topic.slug, count: h.count, lastmod: c.updatedAt });
  }
  return pages;
}

/** Nearby cities (same country first, then by distance) that have an indexable city page. */
export async function neighbourCities(city: Pick<LandingCity, "slug" | "lat" | "lng">, limit = 8) {
  const counts = await landingCounts();
  const rows = await db.city.findMany({
    where: { slug: { in: [...counts.keys()].filter((s) => s !== city.slug && (counts.get(s)?.week ?? 0) >= MIN_ITEMS) } },
    select: { slug: true, name: true, countryCode: true, lat: true, lng: true },
  });
  const dist = (r: { lat: number; lng: number }) => (r.lat - city.lat) ** 2 + ((r.lng - city.lng) * Math.cos((city.lat * Math.PI) / 180)) ** 2;
  return rows
    .sort((a, b) => dist(a) - dist(b))
    .slice(0, limit)
    .map((r) => ({ ...r, count: counts.get(r.slug)?.week ?? 0 }));
}
