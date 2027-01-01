// Phase 15: global search, the Discover hub and recommendations (owned by the search agent).
//   GET search?q=&type=all|events|venues|communities|people|organizers|artists|cities&city=&limit=&adult=1
//   GET discover?city=&adult=1          trending events (RSVP velocity) + category tiles with counts
//   GET recommendations?city=&adult=1   signed in: events in the categories the viewer saved or RSVPed to
// Privacy (ADR-005): only PUBLIC + PUBLISHED events, ACTIVE venues and PUBLIC communities are searchable; people
// appear only when they opted in (Go Together, networking) or run a public creator profile; blocks are enforced in
// both directions; 18+ events/venues need ?adult=1 AND a signed-in viewer; no coordinates of users are returned.
import { recordEvent, visitorQuota } from "@/lib/analytics/server";
import { Prisma, type User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError, peopleReadAllowed } from "@/lib/security";
import { ok, q, qInt, signedIn, type Ctx, type Handler } from "../http";
import { EVENT_CATEGORIES, VENUE_CATEGORIES } from "../taxonomy";
import { blockedIds } from "../events-data";

export const SEARCH_TYPES = ["events", "venues", "communities", "people", "organizers", "artists", "cities"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

/** Trim, collapse whitespace and strip LIKE wildcards. Returns "" for queries too short to search. */
export function cleanQuery(raw: string | undefined) {
  const v = (raw ?? "").replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return v.length >= 2 ? v : "";
}

export function parseTypes(raw: string | undefined): SearchType[] {
  if (!raw || raw === "all") return [...SEARCH_TYPES];
  const want = raw.split(",").filter((t): t is SearchType => (SEARCH_TYPES as readonly string[]).includes(t));
  return want.length ? want : [...SEARCH_TYPES];
}

/** 18+ content is visible only to a signed-in viewer who opted in for this request. */
export const adultAllowed = (ctx: Pick<Ctx, "url" | "user">) => !!ctx.user && ctx.url.searchParams.get("adult") === "1";

/**
 * Trending score from RSVP velocity: recent GOING/INTERESTED RSVPs weigh more than older ones
 * (half-life 48h), GOING counts double. `ageHours` is the RSVP age.
 */
export function velocityScore(rsvps: { status: string; ageHours: number }[]) {
  let s = 0;
  for (const r of rsvps) s += (r.status === "GOING" ? 2 : 1) * Math.pow(0.5, Math.max(0, r.ageHours) / 48);
  return Math.round(s * 1000) / 1000;
}

/** Category weights from saved events (weight 2), GOING (3) and INTERESTED (1) RSVPs; adult dropped unless allowed. */
export function categoryWeights(signals: { category: string; kind: "saved" | "going" | "interested" }[], allowAdult: boolean) {
  const w = new Map<string, number>();
  for (const s of signals) {
    if (s.category === "adult" && !allowAdult) continue;
    w.set(s.category, (w.get(s.category) ?? 0) + (s.kind === "going" ? 3 : s.kind === "saved" ? 2 : 1));
  }
  return [...w.entries()].sort((a, b) => b[1] - a[1]);
}

const label = (list: readonly (readonly [string, string])[], slug: string) => list.find(([s]) => s === slug)?.[1] ?? slug;

// Fixed identifiers only (never user input).
type TrgmTarget = { table: "Event" | "Venue" | "Community" | "Organizer" | "Artist" | "City"; col: string };
async function trgmIds(t: TrgmTarget, query: string, limit: number, where: Prisma.Sql) {
  const col = Prisma.raw(`"${t.col}"`);
  const contains = `%${query}%`;
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM ${Prisma.raw(`"${t.table}"`)}
    WHERE (${col} ILIKE ${contains} OR ${col} % ${query}) AND ${where}
    ORDER BY (${col} ILIKE ${query + "%"}) DESC, similarity(${col}, ${query}) DESC
    LIMIT ${limit}`;
  return rows.map((r) => r.id);
}
function inOrder<T extends { id: string }>(ids: string[], rows: T[]) {
  const pos = new Map(ids.map((id, i) => [id, i]));
  return rows.filter((r) => pos.has(r.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
}
const notIn = (col: string, ids: string[]) =>
  ids.length ? Prisma.sql`(${Prisma.raw(`"${col}"`)} IS NULL OR ${Prisma.raw(`"${col}"`)} NOT IN (${Prisma.join(ids)}))` : Prisma.sql`TRUE`;

async function cityIdFor(slug: string | undefined) {
  if (!slug) return null;
  const c = await db.city.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, countryCode: true } });
  return c;
}

const eventSelect = {
  id: true,
  slug: true,
  title: true,
  category: true,
  startsAt: true,
  timezone: true,
  imageUrl: true,
  isFree: true,
  isAdult: true,
  venueName: true,
  city: { select: { slug: true, name: true } },
  venue: { select: { name: true } },
} satisfies Prisma.EventSelect;
type EventRow = Prisma.EventGetPayload<{ select: typeof eventSelect }>;
const eventOut = (e: EventRow, extra: Record<string, unknown> = {}) => ({
  id: e.id,
  slug: e.slug,
  title: e.title,
  category: e.category,
  categoryLabel: label(EVENT_CATEGORIES, e.category),
  startsAt: e.startsAt,
  timezone: e.timezone,
  imageUrl: e.imageUrl,
  isFree: e.isFree,
  isAdult: e.isAdult,
  venueName: e.venue?.name || e.venueName,
  city: e.city,
  href: `/events/${e.slug}`,
  ...extra,
});

/** Shared Prisma filter for events any visitor may discover. */
function publicEventWhere(blocked: string[], allowAdult: boolean, cityId?: string | null): Prisma.EventWhereInput {
  return {
    status: "PUBLISHED",
    visibility: "PUBLIC",
    ...(allowAdult ? {} : { isAdult: false }),
    ...(cityId ? { cityId } : {}),
    ...(blocked.length ? { OR: [{ createdById: null }, { createdById: { notIn: blocked } }] } : {}),
  };
}

async function searchAll(ctx: Ctx) {
  const query = cleanQuery(q(ctx, "q", 120));
  const types = parseTypes(q(ctx, "type", 120));
  const limit = qInt(ctx, "limit", types.length === 1 ? 24 : 6, 1, 50);
  const empty: Record<string, unknown[]> = Object.fromEntries(types.map((t) => [t, []]));
  if (!query) return ok({ q: "", results: empty, total: 0 });
  const allowAdult = adultAllowed(ctx);
  const blocked = await blockedIds(ctx.user?.id);
  const city = await cityIdFor(q(ctx, "city", 120));
  const now = new Date(Date.now() - 6 * 3600_000); // include events that started in the last 6 hours
  const results: Record<string, unknown[]> = {};

  await Promise.all(
    types.map(async (t) => {
      if (t === "events") {
        const ids = await trgmIds(
          { table: "Event", col: "title" },
          query,
          limit * 3,
          Prisma.sql`"status" = 'PUBLISHED' AND "visibility" = 'PUBLIC' AND "id" IN (SELECT id FROM "EventSchedule" WHERE "effectiveEnd" > ${now})
            ${allowAdult ? Prisma.empty : Prisma.sql`AND "isAdult" = false`}
            ${city ? Prisma.sql`AND "cityId" = ${city.id}` : Prisma.empty} AND ${notIn("createdById", blocked)}`,
        );
        const rows = await db.event.findMany({ where: { id: { in: ids }, ...publicEventWhere(blocked, allowAdult) }, select: eventSelect });
        results.events = inOrder(ids, rows).slice(0, limit).map((e) => eventOut(e));
      } else if (t === "venues") {
        const ids = await trgmIds(
          { table: "Venue", col: "name" },
          query,
          limit,
          Prisma.sql`"status" = 'ACTIVE' ${allowAdult ? Prisma.empty : Prisma.sql`AND "adultOnly" = false`}
            ${city ? Prisma.sql`AND "cityId" = ${city.id}` : Prisma.empty}`,
        );
        const rows = await db.venue.findMany({
          where: { id: { in: ids }, status: "ACTIVE", ...(allowAdult ? {} : { adultOnly: false }) },
          select: { id: true, slug: true, name: true, category: true, address: true, imageUrl: true, ratingAvg: true, adultOnly: true, city: { select: { slug: true, name: true } } },
        });
        results.venues = inOrder(ids, rows).map((v) => ({ ...v, categoryLabel: label(VENUE_CATEGORIES, v.category), href: `/venues/${v.slug}` }));
      } else if (t === "communities") {
        const ids = await trgmIds(
          { table: "Community", col: "name" },
          query,
          limit,
          Prisma.sql`"removed" = false AND "visibility" = 'PUBLIC' AND ${notIn("ownerId", blocked)}
            ${city ? Prisma.sql`AND ("cityId" = ${city.id} OR "cityId" IS NULL)` : Prisma.empty}`,
        );
        const rows = await db.community.findMany({
          where: { id: { in: ids }, removed: false, visibility: "PUBLIC" },
          select: { id: true, slug: true, name: true, category: true, kind: true, memberCount: true, city: { select: { slug: true, name: true } } },
        });
        results.communities = inOrder(ids, rows).map((c) => ({ ...c, href: `/communities/${c.slug}` }));
      } else if (t === "organizers") {
        const ids = await trgmIds({ table: "Organizer", col: "name" }, query, limit, notIn("ownerId", blocked));
        const rows = await db.organizer.findMany({
          where: { id: { in: ids } },
          select: { id: true, slug: true, name: true, verified: true, city: { select: { slug: true, name: true } }, _count: { select: { events: { where: { status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: new Date() } } } } } } },
        });
        results.organizers = inOrder(ids, rows).map(({ _count, ...o }) => ({ ...o, eventCount: _count.events, href: `/organizers/${o.slug}` }));
      } else if (t === "artists") {
        const ids = await trgmIds({ table: "Artist", col: "name" }, query, limit, Prisma.sql`TRUE`);
        const rows = await db.artist.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, name: true, genres: true } });
        results.artists = inOrder(ids, rows).map((a) => ({ ...a, href: `/artists/${a.slug}` }));
      } else if (t === "cities") {
        const ids = await trgmIds({ table: "City", col: "asciiName" }, query, limit, Prisma.sql`TRUE`);
        const rows = await db.city.findMany({
          where: { id: { in: ids } },
          select: { id: true, slug: true, name: true, countryCode: true, population: true },
        });
        // Counted for the found cities only: a relation `_count` would group every event and venue in the database.
        const [ev, ve] = await Promise.all([
          db.event.groupBy({ by: ["cityId"], where: { cityId: { in: ids }, status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: new Date() } } }, _count: { _all: true } }),
          db.venue.groupBy({ by: ["cityId"], where: { cityId: { in: ids }, status: "ACTIVE" }, _count: { _all: true } }),
        ]);
        const events = new Map(ev.map((x) => [x.cityId, x._count._all]));
        const venues = new Map(ve.map((x) => [x.cityId, x._count._all]));
        results.cities = inOrder(ids, rows)
          .sort((a, b) => b.population - a.population)
          .map((c) => ({ id: c.id, slug: c.slug, name: c.name, countryCode: c.countryCode, eventCount: events.get(c.id) ?? 0, venueCount: venues.get(c.id) ?? 0, href: `/cities/${c.slug}` }));
      } else if (t === "people") {
        results.people = ctx.user && (await peopleReadAllowed(ctx.user.id)) ? await searchPeople(ctx.user, query, limit, blocked) : [];
      }
    }),
  );
  const total = Object.values(results).reduce((n, r) => n + r.length, 0);
  // Counts and the kind of search only: never the words, the city or the results.
  const area = types.length === 1 && ["events", "venues", "communities", "people"].includes(types[0]) ? types[0] : "all";
  if (ctx.user || (await visitorQuota(ctx.req, "search")))
    await recordEvent("search_performed", { userId: ctx.user?.id ?? null, props: { area, results: total, filters: city ? 1 : 0 }, req: ctx.req });
  return ok({ q: query, results, total, peopleRequiresSignIn: !ctx.user && types.includes("people") });
}

/** People who opted in to be found (Go Together or networking) or run a public creator profile. Signed-in only. */
async function searchPeople(viewer: User, query: string, limit: number, blocked: string[]) {
  const contains = `%${query}%`;
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT u."id" FROM "User" u
    LEFT JOIN "UserProfile" p ON p."userId" = u."id"
    LEFT JOIN "CreatorProfile" c ON c."userId" = u."id"
    WHERE u."suspended" = false AND u."id" <> ${viewer.id}
      AND (p."showInGoTogether" = true OR p."openToNetworking" = true OR (c."id" IS NOT NULL AND u."role" IN ('CREATOR', 'ADMIN')))
      AND (u."name" ILIKE ${contains} OR u."username" ILIKE ${contains} OR u."name" % ${query})
      ${blocked.length ? Prisma.sql`AND u."id" NOT IN (${Prisma.join(blocked)})` : Prisma.empty}
    ORDER BY (u."username" ILIKE ${query + "%"}) DESC, similarity(u."name", ${query}) DESC
    LIMIT ${limit}`;
  const ids = rows.map((r) => r.id);
  const users = await db.user.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      name: true,
      username: true,
      avatarId: true,
      role: true,
      creator: { select: { category: true } },
      profile: { select: { headline: true, homeCity: { select: { slug: true, name: true } } } },
    },
  });
  const hasPage = (u: (typeof users)[number]) => !!u.creator && (u.role === "CREATOR" || u.role === "ADMIN");
  return inOrder(ids, users).map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    avatarId: u.avatarId,
    headline: u.profile?.headline || u.creator?.category || "",
    city: u.profile?.homeCity ?? null, // city-level only, never coordinates
    isCreator: hasPage(u),
    // Only creators have a public page; anyone else would lead to "not found".
    href: hasPage(u) ? `/${u.username}` : null,
  }));
}

async function discover(ctx: Ctx) {
  const allowAdult = adultAllowed(ctx);
  const blocked = await blockedIds(ctx.user?.id);
  const city = await cityIdFor(q(ctx, "city", 120));
  const now = new Date();
  const horizon = new Date(now.getTime() + 30 * 86400_000);
  const since = new Date(now.getTime() - 7 * 86400_000);
  const where: Prisma.EventWhereInput = { ...publicEventWhere(blocked, allowAdult, city?.id), schedule: { effectiveEnd: { gt: now } }, startsAt: { lte: horizon } };

  // Trending: upcoming events in the city with the most recent RSVP activity.
  const recent = await db.eventRsvp.findMany({
    where: { createdAt: { gte: since }, status: { in: ["GOING", "INTERESTED"] }, event: where },
    select: { eventId: true, status: true, createdAt: true },
    take: 5000,
  });
  const byEvent = new Map<string, { status: string; ageHours: number }[]>();
  for (const r of recent) {
    const list = byEvent.get(r.eventId) ?? [];
    list.push({ status: r.status, ageHours: (now.getTime() - r.createdAt.getTime()) / 3600_000 });
    byEvent.set(r.eventId, list);
  }
  const ranked = [...byEvent.entries()].map(([id, l]) => ({ id, score: velocityScore(l), recent: l.length })).sort((a, b) => b.score - a.score).slice(0, 12);
  let trendingRows = ranked.length ? await db.event.findMany({ where: { id: { in: ranked.map((r) => r.id) } }, select: eventSelect }) : [];
  trendingRows = inOrder(ranked.map((r) => r.id), trendingRows);
  const trending = trendingRows.map((e) => {
    const r = ranked.find((x) => x.id === e.id)!;
    return eventOut(e, { trendScore: r.score, recentRsvps: r.recent });
  });
  // Fill with the soonest events when there is little RSVP activity yet, flagged as "upcoming" (not trending).
  const upcoming =
    trending.length < 8
      ? (await db.event.findMany({ where: { ...where, id: { notIn: trending.map((t) => t.id) } }, orderBy: { startsAt: "asc" }, take: 12 - trending.length, select: eventSelect })).map((e) => eventOut(e))
      : [];

  const [eventCats, venueCats, communityCount] = await Promise.all([
    db.event.groupBy({ by: ["category"], where, _count: { _all: true } }),
    city
      ? db.venue.groupBy({ by: ["category"], where: { cityId: city.id, status: "ACTIVE", ...(allowAdult ? {} : { adultOnly: false }) }, _count: { _all: true } })
      : Promise.resolve([] as { category: string; _count: { _all: number } }[]),
    db.community.count({ where: { removed: false, visibility: "PUBLIC", ...(city ? { cityId: city.id } : {}) } }),
  ]);
  const eventCount = new Map(eventCats.map((c) => [c.category, c._count._all]));
  const categories = EVENT_CATEGORIES.filter(([slug]) => allowAdult || slug !== "adult").map(([slug, name]) => ({
    slug,
    label: name,
    count: eventCount.get(slug) ?? 0,
    href: `/events?category=${slug}${city ? `&city=${city.slug}` : ""}`,
  }));
  const vc = new Map(venueCats.map((c) => [String(c.category), c._count._all]));
  const venueCategories = VENUE_CATEGORIES.filter(([slug]) => vc.has(slug)).map(([slug, name]) => ({ slug, label: name, count: vc.get(slug)!, href: `/venues?category=${slug}${city ? `&city=${city.slug}` : ""}` }));
  return ok({
    city: city ? { slug: city.slug, name: city.name, countryCode: city.countryCode } : null,
    trending,
    upcoming,
    categories: categories.sort((a, b) => b.count - a.count),
    venueCategories,
    communityCount,
    totalUpcoming: [...eventCount.values()].reduce((a, b) => a + b, 0),
    adult: allowAdult,
  });
}

async function recommendations(ctx: Ctx) {
  const user = signedIn(ctx);
  const allowAdult = adultAllowed(ctx);
  const blocked = await blockedIds(user.id);
  const city = await cityIdFor(q(ctx, "city", 120));
  const limit = qInt(ctx, "limit", 12, 1, 30);
  const [saved, rsvps] = await Promise.all([
    db.savedItem.findMany({ where: { userId: user.id, targetType: "EVENT" }, select: { targetId: true }, take: 200, orderBy: { createdAt: "desc" } }),
    db.eventRsvp.findMany({ where: { userId: user.id, status: { in: ["GOING", "INTERESTED"] } }, select: { eventId: true, status: true }, take: 300, orderBy: { createdAt: "desc" } }),
  ]);
  const events = await db.event.findMany({
    where: { id: { in: [...saved.map((s) => s.targetId), ...rsvps.map((r) => r.eventId)] } },
    select: { id: true, category: true },
  });
  const catOf = new Map(events.map((e) => [e.id, e.category]));
  const signals = [
    ...saved.flatMap((s) => (catOf.has(s.targetId) ? [{ category: catOf.get(s.targetId)!, kind: "saved" as const }] : [])),
    ...rsvps.flatMap((r) => (catOf.has(r.eventId) ? [{ category: catOf.get(r.eventId)!, kind: r.status === "GOING" ? ("going" as const) : ("interested" as const) }] : [])),
  ];
  const weights = categoryWeights(signals, allowAdult).slice(0, 5);
  if (!weights.length) return ok({ basedOn: [], items: [], reason: "no-signals" });
  const exclude = [...new Set([...saved.map((s) => s.targetId), ...rsvps.map((r) => r.eventId)])];
  const rows = await db.event.findMany({
    where: {
      ...publicEventWhere(blocked, allowAdult, city?.id),
      schedule: { effectiveEnd: { gt: new Date() } },
      category: { in: weights.map(([c]) => c) },
      id: { notIn: exclude },
    },
    orderBy: { startsAt: "asc" },
    take: 100,
    select: eventSelect,
  });
  const weightOf = new Map(weights);
  const items = rows
    .map((e, i) => ({ e, score: (weightOf.get(e.category) ?? 0) * 10 - i * 0.1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ e }) => eventOut(e, { because: label(EVENT_CATEGORIES, e.category) }));
  return ok({ basedOn: weights.map(([slug]) => ({ slug, label: label(EVENT_CATEGORIES, slug) })), items });
}

export const searchHandler: Handler = async (ctx) => {
  if (ctx.method !== "GET") return null;
  const [head, a] = ctx.path;
  if (a) return null;
  if (head === "search") return searchAll(ctx);
  if (head === "discover") return discover(ctx);
  if (head === "recommendations") return recommendations(ctx);
  throw new HttpError(404, "Not found.");
};
