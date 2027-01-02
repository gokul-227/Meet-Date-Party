import { isAllDay } from "@/lib/all-day";
import { rankedEvents } from "@/lib/event-order";
import { requirePermission } from "@/lib/admin/permissions";
import { recordOnce } from "@/lib/analytics/server";
import { visiblePeer } from "../chat-access";
import { notifyOnce } from "../social-core";
import { assertAllowedText } from "../admin-moderation";
import { plainEventText } from "@/lib/plain-event-text";
// Events, organizers, artists and tickets API (Phase 7, nightlife guide for Phase 8).
// Routes (all under /api):
//   GET  events                      list with filters (city|lat/lng radius, category, genre, preset/from/to, free, priceMax, q, adult, sort, cursor)
//   GET  events/nightlife-guide      city nightlife guide (events, popular, clubs, artists, promoters)
//   GET  events/calendar?month=      signed-in user's RSVPs for a month
//   GET  events/mine                 events the user created or manages
//   GET  events/:idOrSlug            detail (access-checked; ?invite=<token>, ?adult=1)
//   GET  events/:id/ics              iCalendar download
//   GET  events/:id/manage           manager view (registrations, invites, analytics)
//   POST events                      create
//   POST events/:id/update|cancel|rsvp|invite|invite-link|check-in|moderate
//   POST events/:id/rsvps/:rsvpId/approve|decline
//   GET  tickets                     my tickets (GOING/WAITLIST/PENDING)
//   GET  organizers[?city|mine=1], organizers/:slug, organizers/:slug/dashboard; POST organizers, organizers/:id/update
//   GET  artists[?q|city|genre], artists/:slug
import { readCredit } from "@/lib/media/covers";
import { eventAutoDescription } from "@/lib/seo-descriptions";
import { randomBytes } from "node:crypto";
import { Prisma, type Event, type User } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { resolveCitySlug } from "./geo";
import { HttpError, assert, audit, hash, rateLimit, token } from "@/lib/security";
import { eventPictureId } from "@/lib/media/event-picture";
import { body, httpUrl, idSchema, ok, q, qFloat, qInt, signedIn, admin, slugify, type Ctx, type Handler } from "../http";
import { idsNear, validNear } from "../geo";
import { EVENT_CATEGORY_SLUGS, MUSIC_GENRES, NIGHTLIFE_CATEGORIES, NIGHTLIFE_VENUE_CATEGORIES, qualifiesForNightlife } from "../taxonomy";
import { asPreset, decodeOffset, encodeOffset, monthRange, presetRange, safeTimezone } from "../events-dates";
import { setting } from "@/lib/platform-settings";
import { ACTIVE_STATUSES, approvalStatus, canManage, canRsvp, canViewEvent, decideRsvp, describeRrule, normalizeTicketCode, pickPromotions, editNeedsReview, submissionStatus, ticketCode, validRrule, type AccessFacts } from "../events-rules";
import { buildIcs } from "../events-ics";
import { blockedIds, eventCard, eventCardInclude, isAdminUser, isBlockedPair, notify, notifyAdmins, personSelect, rsvpCounts, sourceBadge } from "../events-data";

import { distancePage } from "../distance-page";
import { occursOn } from "../occurrences";

async function skipped(e: { id: string; recurrence: string }) {
  if (!e.recurrence) return [];
  const dates = await db.eventExclusion.findMany({ where: { eventId: e.id }, orderBy: { day: "asc" } });
  return dates.map(row => row.day.toISOString().slice(0, 10));
}

const RESERVED = new Set(["facets", "new", "import", "mine", "calendar", "nightlife-guide", "tickets"]);

// ── helpers ──
async function findEvent(key: string) {
  const e = await db.event.findFirst({
    where: { OR: [{ id: key }, { slug: key }] },
    include: { ...eventCardInclude, organizer: { select: { id: true, slug: true, name: true, verified: true, ownerId: true, bio: true, website: true } } },
  });
  if (!e) throw new HttpError(404, "Event not found.");
  return e;
}
type FullEvent = Awaited<ReturnType<typeof findEvent>>;
const accessEvent = (e: FullEvent | (Event & { organizer?: { ownerId: string | null } | null })) => ({
  visibility: e.visibility,
  status: e.status,
  isAdult: e.isAdult,
  createdById: e.createdById,
  organizerOwnerId: e.organizer?.ownerId ?? null,
});

async function accessFacts(ctx: Ctx, e: FullEvent, tokenRaw?: string): Promise<AccessFacts> {
  const u = ctx.user;
  const [invite, rsvp, blocked] = u
    ? await Promise.all([
        db.eventInvite.findUnique({ where: { eventId_userId: { eventId: e.id, userId: u.id } }, select: { id: true } }),
        db.eventRsvp.findUnique({ where: { eventId_userId: { eventId: e.id, userId: u.id } }, select: { status: true } }),
        isBlockedPair(u.id, e.createdById),
      ])
    : [null, null, false];
  return {
    invited: !!invite,
    hasRsvp: !!rsvp && rsvp.status !== "CANCELED",
    tokenOk: !!tokenRaw && !!e.inviteToken && hash(tokenRaw) === e.inviteToken,
    blocked,
    adultOptIn: q(ctx, "adult", 2) === "1",
  };
}

function requireManager(ctx: Ctx, e: FullEvent) {
  const u = signedIn(ctx);
  if (u.role === "ADMIN" && e.createdById !== u.id && e.organizer?.ownerId !== u.id) requirePermission(u, "listings.manage");
  if (!canManage(accessEvent(e), u)) throw new HttpError(403, "Only the event owner, its organizer or an administrator can do this.");
  return u;
}

async function viewable(ctx: Ctx, key: string, tokenRaw?: string) {
  const e = await findEvent(key);
  const facts = await accessFacts(ctx, e, tokenRaw);
  const res = canViewEvent(accessEvent(e), ctx.user, facts);
  if (!res.ok) {
    if (res.reason === "adult-gate") throw new HttpError(403, ctx.user ? "This event is 18+. Turn on 18+ content to view it." : "This event is 18+. Sign in and turn on 18+ content to view it.");
    throw new HttpError(404, "Event not found.");
  }
  return { e, facts };
}

const newTicketCode = () => ticketCode((n) => randomBytes(n));

/** Promote waitlisted RSVPs into free seats. Must run inside a transaction holding the event row lock. */
async function promoteWaitlist(tx: Prisma.TransactionClient, event: Pick<Event, "id" | "capacity">) {
  const going = await tx.eventRsvp.count({ where: { eventId: event.id, status: "GOING" } });
  if (event.capacity !== null && going >= event.capacity) return [];
  const waiting = await tx.eventRsvp.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: event.capacity === null ? undefined : event.capacity - going, where: { eventId: event.id, status: "WAITLIST" }, select: { id: true, userId: true, createdAt: true } });
  const promote = pickPromotions(event.capacity, going, waiting);
  if (promote.length) await tx.eventRsvp.updateMany({ where: { id: { in: promote.map((p) => p.id) } }, data: { status: "GOING" } });
  return promote.map((p) => p.userId);
}

async function lockEvent(tx: Prisma.TransactionClient, event: Event) {
  const [locked] = await tx.$queryRaw<{updatedAt: Date}[]>`SELECT "updatedAt" FROM "Event" WHERE "id" = ${event.id} FOR UPDATE`;
  assert(locked && locked.updatedAt.getTime() === event.updatedAt.getTime(), 409, "This event changed. Refresh and try again.");
}

// ── list ──
async function listEvents(ctx: Ctx, facets = false) {
  const u = ctx.user;
  const citySlug = q(ctx, "city", 120);
  const city = citySlug ? await db.city.findUnique({ where: { slug: (await resolveCitySlug(citySlug)) ?? citySlug }, select: { id: true, lat: true, lng: true, timezone: true } }) : null;
  if (citySlug && !city) throw new HttpError(404, "City not found.");
  const tz = safeTimezone(q(ctx, "tz", 60) ?? city?.timezone ?? "UTC");
  const preset = asPreset(q(ctx, "preset", 20));
  const range = presetRange(preset, new Date(), tz, { from: q(ctx, "from", 10), to: q(ctx, "to", 10) });
  const sort = (["date", "popularity", "distance"] as const).find((s) => s === q(ctx, "sort", 20)) ?? "date";
  const limit = qInt(ctx, "limit", 24, 1, 60);
  const adult = q(ctx, "adult", 2) === "1" && !!u;
  const blocked = await blockedIds(u?.id);

  const and: Prisma.EventWhereInput[] = [
    { status: "PUBLISHED", visibility: "PUBLIC" },
    { schedule: { effectiveEnd: { gt: new Date(Math.max(Date.now(), +range.from)) } }, ...(range.to ? { startsAt: { lt: range.to } } : {}) },
  ];
  if (city) and.push({ cityId: city.id });
  if (!adult) and.push({ isAdult: false });
  if (blocked.length) and.push({ OR: [{ createdById: null }, { createdById: { notIn: blocked } }] });
  const category = q(ctx, "category", 200);
  if (category && !facets) {
    const cats = category.split(",").filter((c) => (EVENT_CATEGORY_SLUGS as readonly string[]).includes(c));
    if (cats.length) and.push({ category: { in: cats } });
  }
  const genres = (q(ctx, "genre", 400) ?? "").split(",").filter((g) => MUSIC_GENRES.includes(g));
  if (genres.length && !facets) and.push({ genres: { hasSome: genres } });
  if (q(ctx, "free", 5) === "1" || q(ctx, "free", 5) === "true") and.push({ isFree: true });
  const priceMax = qFloat(ctx, "priceMax");
  if (priceMax !== undefined && priceMax >= 0) and.push({ OR: [{ isFree: true }, { priceMinCents: { lte: Math.round(priceMax * 100) } }] });
  const text = q(ctx, "q", 100)?.trim();
  if (text)
    and.push({
      OR: [
        { title: { contains: text, mode: "insensitive" } },
        { description: { contains: text, mode: "insensitive" } },
        { venueName: { contains: text, mode: "insensitive" } },
        { tags: { has: text.toLowerCase() } },
      ],
    });
  for (const [key, field] of [["organizer", "organizer"], ["venue", "venue"]] as const) {
    const slug = q(ctx, key, 120);
    if (slug) and.push({ [field]: { slug } });
  }
  // Events of the public communities someone runs (their name is already public on the community page).
  const communityOwner = q(ctx, "communityOwner", 60);
  if (communityOwner) and.push({ community: { visibility: "PUBLIC", removed: false, owner: { username: communityOwner } } });
  const artist = q(ctx, "artist", 120);
  if (artist) and.push({ artists: { some: { artist: { slug: artist } } } });

  const lat = qFloat(ctx, "lat"),
    lng = qFloat(ctx, "lng");
  let near = validNear(lat, lng, qFloat(ctx, "radiusKm"));
  if (!near && sort === "distance" && city) near = validNear(city.lat, city.lng, qFloat(ctx, "radiusKm") ?? 50);
  let distance = new Map<string, number>();
  if (near && (lat !== undefined || sort === "distance")) {
    const rows = await idsNear("Event", near, 1000);
    distance = new Map(rows.map((r) => [r.id, r.distance_m / 1000]));
    and.push({ id: { in: rows.map((r) => r.id) } });
  }

  if (facets) {
    // Facet counts for the filter sheet: computed without the category/genre filters themselves.
    const rows = await db.event.findMany({ where: { AND: and }, select: { category: true, genres: true }, take: 5000 });
    const cat: Record<string, number> = {},
      gen: Record<string, number> = {};
    for (const r of rows) {
      cat[r.category] = (cat[r.category] ?? 0) + 1;
      for (const g of r.genres) gen[g] = (gen[g] ?? 0) + 1;
    }
    return ok({ total: rows.length, category: cat, genre: gen });
  }
  const total = q(ctx, "cursor", 200) ? null : await db.event.count({ where: { AND: and } });
  let items: Awaited<ReturnType<typeof db.event.findMany<{ include: typeof eventCardInclude }>>>;
  let nextCursor: string | null = null;
  if (sort === "date") {
    ({ items, nextCursor } = await rankedEvents(limit, q(ctx, "cursor", 200), (filter, take) =>
      db.event.findMany({ where: { AND: [...and, filter] }, include: eventCardInclude, orderBy: [{ startsAt: "asc" }, { id: "asc" }], take })));
  } else if (sort === "popularity") {
    const offset = decodeOffset(q(ctx, "cursor", 20));
    items = await db.event.findMany({ where: { AND: and }, include: eventCardInclude, orderBy: [{ rsvps: { _count: "desc" } }, { startsAt: "asc" }, { id: "asc" }], skip: offset, take: limit + 1 });
    if (items.length > limit) {
      items = items.slice(0, limit);
      nextCursor = encodeOffset(offset + limit);
    }
  } else {
    const candidates = await db.event.findMany({
      where: { AND: and }, select: { id: true, startsAt: true },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }], take: 1000,
    });
    const page = distancePage(candidates, distance, limit, q(ctx, "cursor", 256));
    const cards = await db.event.findMany({
      where: { AND: [...and, { id: { in: page.ids } }] }, include: eventCardInclude,
    });
    const byId = new Map(cards.map(card => [card.id, card]));
    items = page.ids.flatMap(id => byId.get(id) ?? []);
    nextCursor = page.nextCursor;
  }
  const counts = await rsvpCounts(items.map((e) => e.id));
  const mine = u ? await db.eventRsvp.findMany({ where: { userId: u.id, eventId: { in: items.map((e) => e.id) } }, select: { eventId: true, status: true } }) : [];
  const myStatus = new Map(mine.map((r) => [r.eventId, r.status]));
  return ok({
    items: items.map((e) =>
      eventCard(e, counts.get(e.id), {
        distanceKm: distance.has(e.id) ? Math.round(distance.get(e.id)! * 10) / 10 : null,
        myRsvp: myStatus.get(e.id) ?? null,
      }),
    ),
    nextCursor,
    total,
    range: { preset, from: range.from, to: range.to, timezone: tz },
  });
}

// ── nightlife guide ──
async function nightlifeGuide(ctx: Ctx) {
  const u = ctx.user;
  const citySlug = q(ctx, "city", 120);
  if (!citySlug) return ok({ city: null, events: [], popular: [], clubs: [], artists: [], promoters: [] });
  const city = await db.city.findUnique({ where: { slug: (await resolveCitySlug(citySlug)) ?? citySlug }, select: { id: true, slug: true, name: true, timezone: true } });
  if (!city) throw new HttpError(404, "City not found.");
  const preset = asPreset(q(ctx, "preset", 20));
  const range = presetRange(preset === "custom" ? "upcoming" : preset, new Date(), city.timezone);
  const adult = q(ctx, "adult", 2) === "1" && !!u;
  const blocked = await blockedIds(u?.id);
  const genre = q(ctx, "genre", 40);
  const base: Prisma.EventWhereInput[] = [
    { cityId: city.id, status: "PUBLISHED", visibility: "PUBLIC" },
    { category: { notIn: ["family"] } },
    { OR: [{ category: { in: [...NIGHTLIFE_CATEGORIES, "concert", "festival"] } }, { venue: { category: { in: [...NIGHTLIFE_VENUE_CATEGORIES] } } }] },
  ];
  if (!adult) base.push({ isAdult: false });
  if (blocked.length) base.push({ OR: [{ createdById: null }, { createdById: { notIn: blocked } }] });
  if (genre && MUSIC_GENRES.includes(genre)) base.push({ genres: { has: genre } });
  const inRange: Prisma.EventWhereInput = { schedule: { effectiveEnd: { gt: new Date(Math.max(Date.now(), +range.from)) } }, ...(range.to ? { startsAt: { lt: range.to } } : {}) };
  const [rawEvents, rawPopular, clubs] = await Promise.all([
    db.event.findMany({ where: { AND: [...base, inRange] }, include: eventCardInclude, orderBy: [{ startsAt: "asc" }, { id: "asc" }], take: 80 }),
    db.event.findMany({
      where: { AND: [...base, { schedule: { effectiveEnd: { gt: new Date() } }, startsAt: { lt: new Date(Date.now() + 30 * 86400000) } }] },
      include: eventCardInclude,
      orderBy: [{ rsvps: { _count: "desc" } }, { startsAt: "asc" }],
      take: 6,
    }),
    db.venue.findMany({
      where: { cityId: city.id, status: "ACTIVE", category: { in: [...NIGHTLIFE_VENUE_CATEGORIES] }, ...(adult ? {} : { adultOnly: false }) },
      select: { id: true, slug: true, name: true, category: true, address: true, imageUrl: true, ratingAvg: true, ratingCount: true, openingHours: true },
      orderBy: [{ ratingCount: "desc" }, { name: "asc" }],
      take: 24,
    }).then(async (rows) => {
      const n = await db.event.groupBy({ by: ["venueId"], where: { venueId: { in: rows.map((v) => v.id) }, schedule: { effectiveEnd: { gt: new Date() } }, status: "PUBLISHED", visibility: "PUBLIC" }, _count: { _all: true } });
      const byVenue = new Map(n.map((x) => [x.venueId, x._count._all]));
      return rows.map((v) => ({ ...v, _count: { events: byVenue.get(v.id) ?? 0 } }));
    }),
  ]);
  const lateConcertOrFestival = (e: (typeof rawEvents)[number]) => qualifiesForNightlife(e.category, e.startsAt, city.timezone, e.venue?.category);
  const events = rawEvents.filter(lateConcertOrFestival);
  const popular = rawPopular.filter(lateConcertOrFestival);
  const ids = [...new Set([...events, ...popular].map((e) => e.id))];
  const counts = await rsvpCounts(ids);
  const mine = u ? await db.eventRsvp.findMany({ where: { userId: u.id, eventId: { in: ids } }, select: { eventId: true, status: true } }) : [];
  const my = new Map(mine.map((r) => [r.eventId, r.status]));
  const card = (e: (typeof events)[number]) => eventCard(e, counts.get(e.id), { myRsvp: my.get(e.id) ?? null });
  const artistIds = await db.eventArtist.findMany({ where: { eventId: { in: events.map((e) => e.id) } }, select: { artist: { select: { slug: true, name: true, genres: true } } } });
  const artistMap = new Map<string, { slug: string; name: string; genres: string[]; gigs: number }>();
  for (const { artist } of artistIds) {
    const a = artistMap.get(artist.slug) ?? { ...artist, gigs: 0 };
    a.gigs++;
    artistMap.set(artist.slug, a);
  }
  const promoMap = new Map<string, { slug: string; name: string; verified: boolean; events: number }>();
  for (const e of events)
    if (e.organizer) {
      const p = promoMap.get(e.organizer.slug) ?? { ...e.organizer, events: 0 };
      p.events++;
      promoMap.set(e.organizer.slug, p);
    }
  return ok({
    city: { slug: city.slug, name: city.name, timezone: city.timezone },
    range: { preset, from: range.from, to: range.to },
    events: events.map(card),
    popular: popular.filter((e) => (counts.get(e.id)?.going ?? 0) + (counts.get(e.id)?.interested ?? 0) > 0).map(card),
    clubs: clubs.map(({ _count, id: _id, ...c }) => ({ ...c, upcomingEvents: _count.events })),
    artists: [...artistMap.values()].sort((a, b) => b.gigs - a.gigs).slice(0, 24),
    promoters: [...promoMap.values()].sort((a, b) => b.events - a.events).slice(0, 24),
  });
}

// ── detail ──
async function eventDetail(ctx: Ctx, key: string) {
  const tokenRaw = q(ctx, "invite", 128);
  const { e, facts } = await viewable(ctx, key, tokenRaw);
  const u = ctx.user;
  const blocked = await blockedIds(u?.id);
  const [counts, waitlist, company, attendees, mine] = await Promise.all([
    rsvpCounts([e.id]),
    db.eventRsvp.count({ where: { eventId: e.id, status: "WAITLIST" } }),
    db.eventRsvp.count({ where: { eventId: e.id, status: { in: ["GOING", "INTERESTED"] }, lookingForCompany: true } }),
    // Who's going is a signed-in detail (sign-up gate): signed-out visitors and crawlers get the counts only.
    !u ? [] : db.eventRsvp.findMany({
      where: { eventId: e.id, status: { in: ["GOING", "INTERESTED"] }, showAttendance: true, user: { suspended: false }, ...(blocked.length ? { userId: { notIn: blocked } } : {}) },
      select: { status: true, user: { select: { ...personSelect, role: true } } },
      orderBy: { createdAt: "asc" },
      take: 24,
    }),
    u ? db.eventRsvp.findUnique({ where: { eventId_userId: { eventId: e.id, userId: u.id } } }) : null,
  ]);
  // Similar upcoming events in the same city (internal links, and the "similar events" fact below).
  const [similar, similarCount] = e.cityId
    ? await Promise.all([
        db.event.findMany({
          where: { cityId: e.cityId, category: e.category, id: { not: e.id }, visibility: "PUBLIC", status: "PUBLISHED", isAdult: false, schedule: { effectiveEnd: { gt: new Date() } } },
          include: eventCardInclude,
          orderBy: { startsAt: "asc" },
          take: 4,
        }),
        db.event.count({
          where: { cityId: e.cityId, category: e.category, id: { not: e.id }, visibility: "PUBLIC", status: "PUBLISHED", isAdult: false, schedule: { effectiveEnd: { gt: new Date() } }, startsAt: { lt: new Date(Date.now() + 30 * 86_400_000) } },
        }),
      ])
    : [[], 0];
  const venue = e.venueId
    ? await db.venue.findUnique({ where: { id: e.venueId }, select: { slug: true, name: true, address: true, lat: true, lng: true, category: true, openingHours: true } })
    : null;
  const manager = canManage(accessEvent(e), u);
  const lat = venue?.lat ?? e.lat,
    lng = venue?.lng ?? e.lng;
  return ok({
    ...eventCard(e, counts.get(e.id)),
    imageCredit: readCredit(e.imageCredit),
    description: plainEventText(e.description),
    autoDescription: e.description.trim()
      ? ""
      : eventAutoDescription({
          title: e.title,
          category: e.category,
          startsAt: e.startsAt,
          endsAt: e.endsAt,
          timezone: e.timezone,
          venueName: venue?.name || e.venueName,
          address: e.address || venue?.address,
          city: e.city?.name ?? "",
          isFree: e.isFree,
          priceMinCents: e.priceMinCents,
          priceMaxCents: e.priceMaxCents,
          currency: e.currency,
          organizer: e.organizer?.name,
          artists: e.artists.map((a) => a.artist.name),
          status: e.status,
          similar: similarCount ? { count: similarCount, noun: `${e.category.replace(/[-_]+/g, " ")} events` } : null,
        }),
    similarInCity: similar.map((x) => eventCard(x)),
    tags: e.tags,
    capacity: e.capacity,
    waitlistEnabled: e.waitlist,
    requireApproval: e.requireApproval,
    ticketUrl: e.ticketUrl,
    externalUrl: e.externalUrl,
    attribution: e.attribution,
    recurrenceText: describeRrule(e.recurrence),
    skipped: await skipped(e),
    lat,
    lng,
    venue,
    organizer: e.organizer ? { slug: e.organizer.slug, name: e.organizer.name, verified: e.organizer.verified, bio: e.organizer.bio, website: e.organizer.website } : null,
    source: sourceBadge(e),
    counts: { ...counts.get(e.id)!, waitlist },
    lookingForCompanyCount: company,
    goTogetherHref: `/go-together/event/${e.id}`,
    // Only creators (and staff) have a public /username page; the client links those names only.
    attendees: attendees.map(({ user: { role, ...person }, status }) => ({ ...person, status, hasPage: role !== "SUBSCRIBER" })),
    myRsvp: mine && mine.status !== "CANCELED" ? { status: mine.status, showAttendance: mine.showAttendance, lookingForCompany: mine.lookingForCompany, ticketCode: mine.status === "GOING" ? mine.ticketCode : null, checkedInAt: mine.checkedInAt } : null,
    canManage: manager,
    canRsvp: canRsvp(accessEvent(e), u, { ...facts, adultOptIn: true }),
    viaInvite: facts.tokenOk,
  });
}

// ── create / update ──
const priceCents = z.number().int().min(0).max(10_000_000).nullable().optional();
export const eventInput = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().max(8000).default(""),
  category: z.enum(EVENT_CATEGORY_SLUGS),
  genres: z.array(z.string().refine((g) => MUSIC_GENRES.includes(g), "Unknown genre.")).max(8).default([]),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(12).default([]),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable().optional(),
  timezone: z.string().max(60).optional(),
  city: z.string().min(1).max(120),
  venueId: idSchema.nullable().optional(),
  venueName: z.string().trim().max(140).default(""),
  address: z.string().trim().max(300).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  isFree: z.boolean().default(false),
  priceMinCents: priceCents,
  priceMaxCents: priceCents,
  currency: z.string().regex(/^[A-Z]{3}$/).default("EUR"),
  ticketUrl: httpUrl.default(""),
  imageUrl: z.union([httpUrl, z.string().refine((v) => !!eventPictureId(v), "Choose a picture.")]).default(""),
  capacity: z.number().int().min(1).max(1_000_000).nullable().optional(),
  waitlist: z.boolean().default(true),
  requireApproval: z.boolean().default(false),
  isAdult: z.boolean().default(false),
  recurrence: z.string().trim().toUpperCase().max(300).refine(validRrule, "Use an RRULE such as FREQ=WEEKLY;BYDAY=FR.").default(""),
  visibility: z.enum(["PUBLIC", "UNLISTED", "PRIVATE"]).default("PUBLIC"),
  organizerId: idSchema.nullable().optional(),
  newOrganizer: z.object({ name: z.string().trim().min(2).max(100), bio: z.string().max(2000).default(""), website: httpUrl.default("") }).nullable().optional(),
  artists: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  /** Creating only: list the event in a community the creator belongs to. */
  community: z.string().trim().max(200).optional(),
});
type EventInput = z.infer<typeof eventInput>;

/** A picture uploaded here can only be used by the person who uploaded it; an event keeps the one it already has. */
async function assertOwnPicture(u: User, imageUrl: string, current?: string) {
  const id = eventPictureId(imageUrl);
  if (!id || imageUrl === current) return;
  assert(await db.media.findFirst({ where: { id, ownerId: u.id, purpose: "event" }, select: { id: true } }), 400, "Upload the picture again.");
}

export async function resolveRefs(u: User, input: EventInput) {
  const city = await db.city.findUnique({ where: { slug: input.city }, select: { id: true, timezone: true, lat: true, lng: true } });
  assert(city, 400, "Choose a valid city.");
  if (input.endsAt) assert(input.endsAt > input.startsAt, 400, "The end time must be after the start time.");
  if (input.priceMinCents != null && input.priceMaxCents != null) assert(input.priceMaxCents >= input.priceMinCents, 400, "Maximum price must be at least the minimum price.");
  let venue: { id: string; name: string; address: string; lat: number; lng: number; adultOnly: boolean } | null = null;
  if (input.venueId) {
    venue = await db.venue.findFirst({ where: { id: input.venueId, cityId: city.id, OR: [{ status: "ACTIVE" }, { claimedById: u.id }] }, select: { id: true, name: true, address: true, lat: true, lng: true, adultOnly: true } });
    assert(venue, 400, "That venue is not available in this city.");
  }
  let organizerId: string | null = null;
  if (input.organizerId) {
    const org = await db.organizer.findUnique({ where: { id: input.organizerId }, select: { id: true, ownerId: true } });
    assert(org && (org.ownerId === u.id || isAdminUser(u)), 403, "You can only publish under organizer profiles you own.");
    organizerId = org.id;
  } else if (input.newOrganizer) {
    const count = await db.organizer.count({ where: { ownerId: u.id } });
    assert(count < 20, 400, "You already manage the maximum number of organizer profiles.");
    const org = await db.organizer.create({ data: { ...input.newOrganizer, slug: slugify(input.newOrganizer.name), ownerId: u.id, cityId: city.id } });
    organizerId = org.id;
  }
  const artists = new Map(input.artists.map(name => [slugify(name, false), name]));
  const artistIds: string[] = [];
  if (artists.size) {
    await db.artist.createMany({ data: [...artists].map(([slug, name]) => ({ slug, name, genres: input.genres })), skipDuplicates: true });
    const rows = await db.artist.findMany({ where: { slug: { in: [...artists.keys()] } }, select: { id: true } });
    artistIds.push(...rows.map(row => row.id));
  }
  return { city, venue, organizerId, artistIds };
}

export function eventData(input: EventInput, refs: Awaited<ReturnType<typeof resolveRefs>>) {
  const { venue, city } = refs;
  return {
    title: input.title,
    description: input.description,
    category: input.category,
    genres: [...new Set(input.genres)],
    tags: [...new Set(input.tags)],
    startsAt: input.startsAt,
    endsAt: input.endsAt ?? null,
    timezone: safeTimezone(input.timezone ?? city.timezone),
    cityId: city.id,
    venueId: venue?.id ?? null,
    venueName: venue ? venue.name : input.venueName,
    address: input.address || venue?.address || "",
    lat: venue?.lat ?? input.lat ?? null,
    lng: venue?.lng ?? input.lng ?? null,
    isFree: input.isFree,
    priceMinCents: input.isFree ? null : (input.priceMinCents ?? null),
    priceMaxCents: input.isFree ? null : (input.priceMaxCents ?? null),
    currency: input.currency,
    ticketUrl: input.ticketUrl,
    imageUrl: input.imageUrl,
    capacity: input.capacity ?? null,
    waitlist: input.waitlist,
    requireApproval: input.requireApproval,
    isAdult: input.isAdult || !!venue?.adultOnly,
    recurrence: input.recurrence.replace(/^RRULE:/, ""),
    visibility: input.visibility,
    organizerId: refs.organizerId,
  };
}

async function createEvent(ctx: Ctx) {
  const u = signedIn(ctx);
  await rateLimit(`event-create:${u.id}`, 20, 3600);
  const input = await body(ctx.req, eventInput);
  await assertAllowedText(input.title, input.description, input.venueName);
  assert(input.startsAt.getTime() > Date.now() - 86400000, 400, "The start time cannot be in the past.");
  await assertOwnPicture(u, input.imageUrl);
  const refs = await resolveRefs(u, input);
  const data = eventData(input, refs);
  let communityId: string | null = null;
  if (input.community) {
    const c = await db.community.findFirst({ where: { slug: input.community, members: { some: { userId: u.id, status: "ACTIVE" } } }, select: { id: true } });
    assert(c, 403, "Join the community before you plan an event for it.");
    communityId = c.id;
  }
  const status = submissionStatus({ isAdult: data.isAdult, category: data.category, visibility: data.visibility }, isAdminUser(u), await setting("events.requireReview", false));
  const inviteRaw = data.visibility === "PUBLIC" ? null : token();
  const e = await db.event.create({
    data: {
      ...data,
      slug: slugify(input.title),
      status,
      createdById: u.id,
      communityId,
      inviteToken: inviteRaw ? hash(inviteRaw) : null,
      artists: { create: refs.artistIds.map((artistId) => ({ artistId })) },
    },
  });
  if (status === "PENDING_REVIEW") await notifyAdmins("event.review", `New event awaiting review: ${e.title}`, `/admin/moderation?event=${e.id}`);
  return ok({ id: e.id, slug: e.slug, status, inviteUrl: inviteRaw ? `/events/${e.slug}?invite=${inviteRaw}` : null }, 201);
}

async function updateEvent(ctx: Ctx, e: FullEvent) {
  const u = requireManager(ctx, e);
  assert(e.status !== "CANCELED", 400, "Canceled events cannot be edited.");
  const input = await body(ctx.req, eventInput);
  await assertAllowedText(input.title, input.description, input.venueName);
  await assertOwnPicture(u, input.imageUrl, e.imageUrl);
  const refs = await resolveRefs(u, { ...input, organizerId: input.organizerId === undefined ? e.organizerId : input.organizerId });
  const data = eventData(input, refs);
  let status = e.status;
  if (editNeedsReview(e, data, isAdminUser(u), await setting("events.requireReview", false))) status = "PENDING_REVIEW";
  let inviteRaw: string | null = null;
  let inviteToken = e.inviteToken;
  if (data.visibility === "PUBLIC") inviteToken = null;
  else if (!inviteToken) {
    inviteRaw = token();
    inviteToken = hash(inviteRaw);
  }
  const promoted = await db.$transaction(async (tx) => {
    await lockEvent(tx, e);
    if (data.capacity !== null) {
      const going = await tx.eventRsvp.count({ where: { eventId: e.id, status: "GOING" } });
      assert(data.capacity >= going, 409, "Capacity cannot be lower than the confirmed guest count.");
    }
    await tx.event.update({ where: { id: e.id }, data: { ...data, status, inviteToken, artists: { deleteMany: {}, create: refs.artistIds.map((artistId) => ({ artistId })) } } });
    return promoteWaitlist(tx, { id: e.id, capacity: data.capacity });
  });
  await notify(promoted, "event.waitlist.promoted", `A spot opened up: you're going to ${data.title}.`, `/events/${e.slug}`);
  // Guests planned around the old time and place, so a change to either must reach them.
  const moved = e.startsAt.getTime() !== new Date(data.startsAt).getTime() && "time";
  const relocated = ((e.venueId ?? null) !== (data.venueId ?? null) || e.venueName !== data.venueName) && "place";
  const changed = [moved, relocated].filter(Boolean).join(" and ");
  if (changed && status === "PUBLISHED") {
    const guests = await db.eventRsvp.findMany({ where: { eventId: e.id, status: { in: ACTIVE_STATUSES }, userId: { notIn: [u.id, ...promoted] } }, select: { userId: true } });
    await notify(guests.map((g) => g.userId), "event.changed", `${data.title} has a new ${changed}. Check the details.`, `/events/${e.slug}`);
  }
  if (status === "PENDING_REVIEW" && e.status !== "PENDING_REVIEW") await notifyAdmins("event.review", `Edited event awaiting review: ${data.title}`, `/admin/moderation?event=${e.id}`);
  if (isAdminUser(u) && u.id !== e.createdById) await audit(u.id, "event.update", e.id);
  return ok({ id: e.id, slug: e.slug, status, inviteUrl: inviteRaw ? `/events/${e.slug}?invite=${inviteRaw}` : null });
}

// ── RSVP ──
const rsvpInput = z.object({
  status: z.enum(["INTERESTED", "GOING", "NONE"]),
  showAttendance: z.boolean().optional(),
  lookingForCompany: z.boolean().optional(),
  invite: z.string().max(128).optional(),
});
async function rsvp(ctx: Ctx, key: string) {
  const u = signedIn(ctx);
  await rateLimit(`rsvp:${u.id}`, 60, 60);
  const input = await body(ctx.req, rsvpInput);
  const e = await findEvent(key);
  const facts = await accessFacts(ctx, e, input.invite);
  const access = accessEvent(e);
  if (input.status === "NONE") {
    const promoted = await db.$transaction(async (tx) => {
      await lockEvent(tx, e);
      const existing = await tx.eventRsvp.findUnique({ where: { eventId_userId: { eventId: e.id, userId: u.id } } });
      if (!existing || existing.status === "CANCELED" || existing.status === "DECLINED") return [];
      await tx.eventRsvp.update({ where: { id: existing.id }, data: { status: "CANCELED", lookingForCompany: false } });
      return existing.status === "GOING" ? promoteWaitlist(tx, e) : [];
    });
    await notify(promoted, "event.waitlist.promoted", `A spot opened up: you're going to ${e.title}.`, `/events/${e.slug}`);
    return ok({ status: null, promoted: promoted.length });
  }
  if (!canRsvp(access, u, facts)) {
    if (!canViewEvent(access, u, { ...facts, adultOptIn: true }).ok) throw new HttpError(404, "Event not found.");
    throw new HttpError(400, e.status === "CANCELED" ? "This event was canceled." : "RSVPs are closed for this event.");
  }
  assert(e.startsAt.getTime() > Date.now() - 6 * 3600000, 400, "This event has already happened.");
  const profile = await db.userProfile.findUnique({ where: { userId: u.id }, select: { showAttendance: true } });
  const result = await db.$transaction(async (tx) => {
    await lockEvent(tx, e);
    const goingOthers = await tx.eventRsvp.count({ where: { eventId: e.id, status: "GOING", userId: { not: u.id } } });
    const cur = await tx.eventRsvp.findUnique({ where: { eventId_userId: { eventId: e.id, userId: u.id } } });
    if (e.visibility !== "PUBLIC" && !facts.invited && !facts.tokenOk && !canManage(access, u))
      assert(cur && cur.status !== "CANCELED", 404, "Event not found.");
    const decision = decideRsvp({
      want: input.status as "INTERESTED" | "GOING",
      current: cur && cur.status !== "CANCELED" ? cur.status : null,
      capacity: e.capacity,
      goingOthers,
      requireApproval: e.requireApproval,
      waitlist: e.waitlist,
      isManager: canManage(access, u),
    });
    if ("error" in decision) throw new HttpError(409, decision.error);
    const flags = {
      showAttendance: input.showAttendance ?? cur?.showAttendance ?? profile?.showAttendance ?? false,
      lookingForCompany: input.lookingForCompany ?? cur?.lookingForCompany ?? false,
    };
    const row = cur
      ? await tx.eventRsvp.update({ where: { id: cur.id }, data: { status: decision.status, ...flags } })
      : await tx.eventRsvp.create({ data: { eventId: e.id, userId: u.id, status: decision.status, ticketCode: newTicketCode(), ...flags } });
    const promoted = cur?.status === "GOING" && decision.status !== "GOING" ? await promoteWaitlist(tx, e) : [];
    return { row, promoted, wasStatus: cur?.status };
  });
  await notify(result.promoted, "event.waitlist.promoted", `A spot opened up: you're going to ${e.title}.`, `/events/${e.slug}`);
  const owners = [e.createdById, e.organizer?.ownerId].filter((x): x is string => !!x && x !== u.id);
  if (result.row.status === "PENDING_APPROVAL" && result.wasStatus !== "PENDING_APPROVAL")
    for (const owner of new Set(owners)) await notifyOnce(owner, "event.rsvp.request", `${u.name} asked to join ${e.title}.`.slice(0, 300), `/events/${e.slug}/manage`, undefined, u.id);
  const r = result.row;
  // Activation: a member's first RSVP (going or interested). The event itself is never sent.
  if (r.status === "GOING" || r.status === "INTERESTED") await recordOnce("first_value_reached", u.id, { props: { value: "rsvp" }, req: ctx.req });
  return ok({ status: r.status, showAttendance: r.showAttendance, lookingForCompany: r.lookingForCompany, ticketCode: r.status === "GOING" ? r.ticketCode : null });
}

async function decideRequest(ctx: Ctx, e: FullEvent, rsvpId: string, action: "approve" | "decline") {
  const u = requireManager(ctx, e);
  const out = await db.$transaction(async (tx) => {
    await lockEvent(tx, e);
    const r = await tx.eventRsvp.findFirst({ where: { id: rsvpId, eventId: e.id } });
    assert(r, 404, "Registration not found.");
    if (action === "decline") {
      assert(["PENDING_APPROVAL", "WAITLIST", "GOING"].includes(r.status), 400, "Only pending, waitlisted or going registrations can be declined.");
      await tx.eventRsvp.update({ where: { id: r.id }, data: { status: "DECLINED", lookingForCompany: false } });
      const promoted = r.status === "GOING" ? await promoteWaitlist(tx, e) : [];
      return { userId: r.userId, status: "DECLINED" as const, promoted };
    }
    assert(r.status === "PENDING_APPROVAL" || r.status === "DECLINED", 400, "This registration is not awaiting approval.");
    const going = await tx.eventRsvp.count({ where: { eventId: e.id, status: "GOING" } });
    const next = approvalStatus(e.capacity, going, e.waitlist);
    if (!next) throw new HttpError(409, "The event is full and has no waitlist.");
    await tx.eventRsvp.update({ where: { id: r.id }, data: { status: next } });
    return { userId: r.userId, status: next, promoted: [] as string[] };
  });
  await notify(
    [out.userId],
    `event.rsvp.${action}`,
    out.status === "DECLINED" ? `Your request for ${e.title} was declined.` : out.status === "GOING" ? `You're in! Your request for ${e.title} was approved.` : `Your request for ${e.title} was approved: you're on the waitlist.`,
    `/events/${e.slug}`,
  );
  await notify(out.promoted, "event.waitlist.promoted", `A spot opened up: you're going to ${e.title}.`, `/events/${e.slug}`);
  if (isAdminUser(u) && u.id !== e.createdById) await audit(u.id, `event.rsvp.${action}`, rsvpId, e.id);
  return ok({ status: out.status });
}

async function cancelEvent(ctx: Ctx, e: FullEvent) {
  const u = requireManager(ctx, e);
  assert(e.status !== "CANCELED", 400, "This event is already canceled.");
  await db.event.update({ where: { id: e.id }, data: { status: "CANCELED" } });
  const people = await db.eventRsvp.findMany({ where: { eventId: e.id, status: { in: ACTIVE_STATUSES }, userId: { not: u.id } }, select: { userId: true } });
  await notify(people.map((p) => p.userId), "event.canceled", `${e.title} has been canceled.`, `/events/${e.slug}`);
  if (isAdminUser(u) && u.id !== e.createdById) await audit(u.id, "event.cancel", e.id);
  return ok({ status: "CANCELED" });
}

async function inviteUsers(ctx: Ctx, e: FullEvent) {
  const u = requireManager(ctx, e);
  await rateLimit(`event-invite:${u.id}`, 30, 3600);
  const { usernames } = await body(ctx.req, z.object({ usernames: z.array(z.string().trim().toLowerCase().min(1).max(30)).min(1).max(50) }));
  const users = await db.user.findMany({ where: { username: { in: usernames }, suspended: false }, select: { id: true, username: true } });
  const blocked = new Set(await blockedIds(u.id));
  const ok_ = users.filter((x) => !blocked.has(x.id) && x.id !== u.id);
  // Every invitation notifies someone who did not ask for it: cap the people one member can invite per day.
  if (ok_.length) await rateLimit(`event-invitees:${u.id}`, 200, 86400, "You have sent the maximum number of invitations for today. Try again tomorrow.", ok_.length);
  const created = await db.eventInvite.createManyAndReturn({ select: { userId: true }, data: ok_.map((x) => ({ eventId: e.id, userId: x.id, invitedBy: u.id })), skipDuplicates: true });
  await notify(created.map((x) => x.userId), "event.invite", `${u.name} invited you to ${e.title}.`, `/events/${e.slug}`);
  const found = new Set(ok_.map((x) => x.username));
  return ok({ invited: created.length, notFound: usernames.filter((n) => !found.has(n)) });
}

async function checkIn(ctx: Ctx, e: FullEvent) {
  requireManager(ctx, e);
  assert(e.status === "PUBLISHED", 409, "Check-in is closed for this event.");
  // A ticket code (typed or scanned), or a guest picked from the list by someone at the door who knows them.
  const input = await body(ctx.req, z.union([z.object({ code: z.string().min(1).max(200) }), z.object({ rsvpId: z.string().min(1).max(64) })]));
  let r;
  if ("rsvpId" in input) {
    r = await db.eventRsvp.findFirst({ where: { eventId: e.id, id: input.rsvpId }, include: { user: { select: personSelect } } });
    assert(r, 404, "This guest is not on the list for this event.");
  } else {
    // Accept a bare code or a scanned payload that contains one.
    const match = /MDP-?[A-Z2-9]{4}-?[A-Z2-9]{4}-?[A-Z2-9]{4}/i.exec(input.code);
    const normalized = normalizeTicketCode(match ? match[0] : input.code);
    assert(normalized, 400, "That is not a valid ticket code.");
    r = await db.eventRsvp.findFirst({ where: { eventId: e.id, ticketCode: normalized }, include: { user: { select: personSelect } } });
    assert(r, 404, "No ticket with this code for this event.");
  }
  assert(r.status === "GOING", 409, `This ticket is not valid for entry (status: ${r.status.toLowerCase().replace("_", " ")}).`);
  const res = await db.eventRsvp.updateMany({ where: { id: r.id, checkedInAt: null, status: "GOING", event: { status: "PUBLISHED" } }, data: { checkedInAt: new Date() } });
  if (res.count === 0) {
    const again = await db.eventRsvp.findUnique({ where: { id: r.id }, select: { checkedInAt: true } });
    const at = again?.checkedInAt?.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: safeTimezone(e.timezone) });
    throw new HttpError(409, at ? `Already checked in: ${at}.` : "This ticket is no longer valid for entry.");
  }
  return ok({ ok: true, attendee: r.user, ticketCode: r.ticketCode, rsvpId: r.id, checkedInAt: new Date() });
}

async function manageView(ctx: Ctx, e: FullEvent) {
  requireManager(ctx, e);
  const [rsvps, invites, byStatus, checkedIn] = await Promise.all([
    db.eventRsvp.findMany({
      where: { eventId: e.id, status: { in: ["GOING", "WAITLIST", "PENDING_APPROVAL", "DECLINED"] } },
      select: { id: true, status: true, checkedInAt: true, createdAt: true, user: { select: personSelect } },
      orderBy: { createdAt: "asc" },
      take: 1000,
    }),
    db.eventInvite.findMany({ where: { eventId: e.id }, select: { id: true, acceptedAt: true, createdAt: true, user: { select: personSelect } }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.eventRsvp.groupBy({ by: ["status"], where: { eventId: e.id }, _count: { _all: true } }),
    db.eventRsvp.count({ where: { eventId: e.id, checkedInAt: { not: null } } }),
  ]);
  const since = new Date(Date.now() - 14 * 86400000);
  const recent = await db.eventRsvp.findMany({ where: { eventId: e.id, createdAt: { gte: since } }, select: { createdAt: true } });
  const daily: Record<string, number> = {};
  for (let i = 13; i >= 0; i--) daily[new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)] = 0;
  for (const r of recent) {
    const k = r.createdAt.toISOString().slice(0, 10);
    if (k in daily) daily[k]++;
  }
  const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count._all]));
  const artists = await db.eventArtist.findMany({ where: { eventId: e.id }, select: { artist: { select: { name: true } } } });
  const city = await db.city.findUnique({ where: { id: e.cityId }, select: { slug: true, name: true } });
  return ok({
    event: {
      id: e.id,
      slug: e.slug,
      title: e.title,
      description: plainEventText(e.description),
      category: e.category,
      genres: e.genres,
      tags: e.tags,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      timezone: e.timezone,
      city,
      venueId: e.venueId,
      venueName: e.venueName,
      address: e.address,
      lat: e.lat,
      lng: e.lng,
      isFree: e.isFree,
      priceMinCents: e.priceMinCents,
      priceMaxCents: e.priceMaxCents,
      currency: e.currency,
      ticketUrl: e.ticketUrl,
      imageUrl: e.imageUrl,
      capacity: e.capacity,
      waitlist: e.waitlist,
      requireApproval: e.requireApproval,
      isAdult: e.isAdult,
      recurrence: e.recurrence,
      skipped: await skipped(e),
      visibility: e.visibility,
      status: e.status,
      organizerId: e.organizerId,
      artists: artists.map((a) => a.artist.name),
      hasInviteLink: !!e.inviteToken,
    },
    rsvps,
    invites,
    stats: { counts, checkedIn, capacity: e.capacity, fillRate: e.capacity ? Math.round(((counts.GOING ?? 0) / e.capacity) * 100) : null, daily },
  });
}

// ── tickets & calendar ──
async function myTickets(ctx: Ctx) {
  const u = signedIn(ctx);
  const past = q(ctx, "past", 2) === "1";
  const now = new Date(Date.now() - 6 * 3600000);
  const rows = await db.eventRsvp.findMany({
    where: { userId: u.id, status: { in: ["GOING", "WAITLIST", "PENDING_APPROVAL"] }, event: { status: { in: ["PUBLISHED", "CANCELED"] }, OR: [{ createdById: null }, { createdBy: visiblePeer(u.id) }], startsAt: past ? { lt: now } : { gte: now } } },
    include: { event: { include: eventCardInclude } },
    orderBy: { event: { startsAt: past ? "desc" : "asc" } },
    take: 100,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      status: r.status,
      ticketCode: r.status === "GOING" && r.event.status === "PUBLISHED" ? r.ticketCode : null,
      checkedInAt: r.checkedInAt,
      event: eventCard(r.event),
    })),
  );
}

async function calendar(ctx: Ctx) {
  const u = signedIn(ctx);
  const tz = safeTimezone(q(ctx, "tz", 60));
  const range = monthRange(q(ctx, "month", 7), new Date(), tz);
  const rows = await db.eventRsvp.findMany({
    where: { userId: u.id, status: { in: ["GOING", "INTERESTED", "WAITLIST", "PENDING_APPROVAL"] }, event: { OR: [{ createdById: null }, { createdBy: visiblePeer(u.id) }], startsAt: { gte: range.from, lt: range.to }, status: { in: ["PUBLISHED", "CANCELED"] } } },
    include: { event: { include: eventCardInclude } },
    orderBy: { event: { startsAt: "asc" } },
    take: 300,
  });
  return ok({ month: range.month, timezone: tz, items: rows.map((r) => ({ status: r.status, event: eventCard(r.event) })) });
}

async function myEvents(ctx: Ctx) {
  const u = signedIn(ctx);
  const rows = await db.event.findMany({
    where: { OR: [{ createdById: u.id }, { organizer: { ownerId: u.id } }] },
    include: eventCardInclude,
    orderBy: { startsAt: "desc" },
    take: 100,
  });
  const counts = await rsvpCounts(rows.map((e) => e.id));
  return ok(rows.map((e) => eventCard(e, counts.get(e.id))));
}

// ── organizers & artists ──
const organizerInput = z.object({ name: z.string().trim().min(2).max(100), bio: z.string().max(2000).default(""), website: httpUrl.default(""), city: z.string().max(120).optional() });

async function organizerPage(ctx: Ctx, slug: string) {
  const org = await db.organizer.findUnique({ where: { slug }, include: { city: { select: { slug: true, name: true } } } });
  assert(org, 404, "Organizer not found.");
  const u = ctx.user;
  const adult = q(ctx, "adult", 2) === "1" && !!u;
  const blocked = await blockedIds(u?.id);
  const where: Prisma.EventWhereInput = {
    organizerId: org.id,
    status: { in: ["PUBLISHED", "CANCELED"] },
    visibility: "PUBLIC",
    ...(adult ? {} : { isAdult: false }),
    ...(blocked.length ? { OR: [{ createdById: null }, { createdById: { notIn: blocked } }] } : {}),
  };
  const [upcoming, past, pastCount] = await Promise.all([
    db.event.findMany({ where: { ...where, schedule: { effectiveEnd: { gt: new Date() } } }, include: eventCardInclude, orderBy: { startsAt: "asc" }, take: 50 }),
    db.event.findMany({ where: { ...where, startsAt: { lt: new Date() } }, include: eventCardInclude, orderBy: { startsAt: "desc" }, take: 12 }),
    db.event.count({ where: { ...where, startsAt: { lt: new Date() } } }),
  ]);
  const counts = await rsvpCounts([...upcoming, ...past].map((e) => e.id));
  return ok({
    organizer: { id: org.id, slug: org.slug, name: org.name, bio: org.bio, website: org.website, verified: org.verified, city: org.city, source: org.sourceKey ? `Imported from ${org.sourceKey}` : "User-created" },
    canManage: !!u && (org.ownerId === u.id || isAdminUser(u)),
    upcoming: upcoming.map((e) => eventCard(e, counts.get(e.id))),
    past: past.map((e) => eventCard(e, counts.get(e.id))),
    pastCount,
  });
}

async function organizerDashboard(ctx: Ctx, slug: string) {
  const u = signedIn(ctx);
  const org = await db.organizer.findUnique({ where: { slug } });
  assert(org, 404, "Organizer not found.");
  assert(org.ownerId === u.id || isAdminUser(u), 403, "Only the organizer's owner can open the dashboard.");
  const events = await db.event.findMany({ where: { organizerId: org.id }, include: eventCardInclude, orderBy: { startsAt: "desc" }, take: 200 });
  const ids = events.map((e) => e.id);
  const [byStatus, checkins] = await Promise.all([
    ids.length ? db.eventRsvp.groupBy({ by: ["eventId", "status"], where: { eventId: { in: ids } }, _count: { _all: true } }) : [],
    ids.length ? db.eventRsvp.groupBy({ by: ["eventId"], where: { eventId: { in: ids }, checkedInAt: { not: null } }, _count: { _all: true } }) : [],
  ]);
  const per = new Map<string, Record<string, number>>();
  for (const r of byStatus) per.set(r.eventId, { ...(per.get(r.eventId) ?? {}), [r.status]: r._count._all });
  const ci = new Map(checkins.map((c) => [c.eventId, c._count._all]));
  const rows = events.map((e) => ({ ...eventCard(e), capacity: e.capacity, stats: { ...(per.get(e.id) ?? {}), checkedIn: ci.get(e.id) ?? 0 } }));
  const sum = (k: string) => rows.reduce((a, r) => a + ((r.stats as Record<string, number>)[k] ?? 0), 0);
  return ok({
    organizer: { id: org.id, slug: org.slug, name: org.name, bio: org.bio, website: org.website, verified: org.verified },
    events: rows,
    totals: { events: rows.length, upcoming: events.filter((e) => e.startsAt > new Date()).length, going: sum("GOING"), interested: sum("INTERESTED"), waitlist: sum("WAITLIST"), pending: sum("PENDING_APPROVAL"), checkedIn: sum("checkedIn") },
  });
}

async function artistPage(ctx: Ctx, slug: string) {
  const a = await db.artist.findUnique({ where: { slug } });
  assert(a, 404, "Artist not found.");
  const u = ctx.user;
  const adult = q(ctx, "adult", 2) === "1" && !!u;
  const where: Prisma.EventWhereInput = { artists: { some: { artistId: a.id } }, status: "PUBLISHED", visibility: "PUBLIC", ...(adult ? {} : { isAdult: false }) };
  const [upcoming, past] = await Promise.all([
    db.event.findMany({ where: { ...where, schedule: { effectiveEnd: { gt: new Date() } } }, include: eventCardInclude, orderBy: { startsAt: "asc" }, take: 50 }),
    db.event.findMany({ where: { ...where, startsAt: { lt: new Date() } }, include: eventCardInclude, orderBy: { startsAt: "desc" }, take: 12 }),
  ]);
  const counts = await rsvpCounts([...upcoming, ...past].map((e) => e.id));
  return ok({
    artist: { slug: a.slug, name: a.name, genres: a.genres, bio: a.bio, source: a.sourceKey ? `Imported from ${a.sourceKey}` : "Added with a user-submitted event" },
    upcoming: upcoming.map((e) => eventCard(e, counts.get(e.id))),
    past: past.map((e) => eventCard(e, counts.get(e.id))),
  });
}

async function listArtists(ctx: Ctx) {
  const text = q(ctx, "q", 80)?.trim();
  const genre = q(ctx, "genre", 40);
  const citySlug = q(ctx, "city", 120);
  const where: Prisma.ArtistWhereInput = {};
  if (text) where.name = { contains: text, mode: "insensitive" };
  if (genre && MUSIC_GENRES.includes(genre)) where.genres = { has: genre };
  if (citySlug) where.events = { some: { event: { city: { slug: citySlug }, status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: new Date() } } } } };
  const rows = await db.artist.findMany({ where, select: { slug: true, name: true, genres: true, _count: { select: { events: true } } }, orderBy: { name: "asc" }, take: qInt(ctx, "limit", 40, 1, 100) });
  return ok(rows.map(({ _count, ...a }) => ({ ...a, events: _count.events })));
}

async function listOrganizers(ctx: Ctx) {
  if (q(ctx, "mine", 2) === "1") {
    const u = signedIn(ctx);
    return ok(await db.organizer.findMany({ where: { ownerId: u.id }, select: { id: true, slug: true, name: true, verified: true }, orderBy: { name: "asc" } }));
  }
  const citySlug = q(ctx, "city", 120);
  const text = q(ctx, "q", 80)?.trim();
  const rows = await db.organizer.findMany({
    where: { ...(citySlug ? { city: { slug: citySlug } } : {}), ...(text ? { name: { contains: text, mode: "insensitive" } } : {}) },
    select: { slug: true, name: true, verified: true, bio: true, _count: { select: { events: { where: { status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: new Date() } } } } } } },
    orderBy: [{ verified: "desc" }, { name: "asc" }],
    take: 60,
  });
  return ok(rows.map(({ _count, ...o }) => ({ ...o, upcomingEvents: _count.events })));
}

// ── dispatcher ──
export const eventsHandler: Handler = async (ctx) => {
  const [head, a, b, c, d] = ctx.path;
  const GET = ctx.method === "GET";

  if (head === "tickets") return GET && !a ? myTickets(ctx) : null;

  if (head === "artists") {
    if (!GET) return null;
    if (!a) return listArtists(ctx);
    if (!b) return artistPage(ctx, a);
    return null;
  }

  if (head === "organizers") {
    if (GET) {
      if (!a) return listOrganizers(ctx);
      if (!b) return organizerPage(ctx, a);
      if (b === "dashboard" && !c) return organizerDashboard(ctx, a);
      return null;
    }
    if (!a) {
      const u = signedIn(ctx);
      await rateLimit(`organizer-create:${u.id}`, 10, 3600);
      const input = await body(ctx.req, organizerInput);
      assert((await db.organizer.count({ where: { ownerId: u.id } })) < 20, 400, "You already manage the maximum number of organizer profiles.");
      const city = input.city ? await db.city.findUnique({ where: { slug: input.city }, select: { id: true } }) : null;
      const org = await db.organizer.create({ data: { name: input.name, bio: input.bio, website: input.website, slug: slugify(input.name), ownerId: u.id, cityId: city?.id ?? null } });
      return ok({ id: org.id, slug: org.slug }, 201);
    }
    if (b === "update" && !c) {
      const u = signedIn(ctx);
      const org = await db.organizer.findFirst({ where: { OR: [{ id: a }, { slug: a }] } });
      assert(org, 404, "Organizer not found.");
      assert(org.ownerId === u.id || isAdminUser(u), 403, "Only the organizer's owner can edit it.");
      const input = await body(ctx.req, organizerInput);
      await db.organizer.update({ where: { id: org.id }, data: { name: input.name, bio: input.bio, website: input.website } });
      if (isAdminUser(u) && org.ownerId !== u.id) await audit(u.id, "organizer.update", org.id);
      return ok({ id: org.id, slug: org.slug });
    }
    return null;
  }

  if (head !== "events") return null;

  if (GET) {
    if (!a) return listEvents(ctx);
    if (a === "facets" && !b) return listEvents(ctx, true);
    if (a === "nightlife-guide" && !b) return nightlifeGuide(ctx);
    if (a === "calendar" && !b) return calendar(ctx);
    if (a === "mine" && !b) return myEvents(ctx);
    if (RESERVED.has(a)) return null;
    if (!b) return eventDetail(ctx, a);
    if (b === "ics" && !c) {
      const { e } = await viewable(ctx, a, q(ctx, "invite", 128));
      const venue = e.venueId ? await db.venue.findUnique({ where: { id: e.venueId }, select: { name: true, address: true } }) : null;
      const ics = buildIcs({
        allDay: isAllDay(e),
        sequence: e.calendarSequence, timezone: e.timezone, skipped: await skipped(e),
        id: e.id,
        title: e.title,
        description: plainEventText(e.description),
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        location: [venue?.name || e.venueName, venue?.address || e.address].filter(Boolean).join(", "),
        url: `${ctx.url.origin}/events/${e.slug}`,
        recurrence: e.recurrence,
        status: e.status,
        updatedAt: e.updatedAt,
      });
      return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${e.slug}.ics"`, "Cache-Control": "private, no-store" } });
    }
    if (b === "manage" && !c) return manageView(ctx, await findEvent(a));
    return null;
  }

  // POST
  if (!a) return createEvent(ctx);
  if (RESERVED.has(a)) return null;
  if (b === "rsvp" && !c) return rsvp(ctx, a);
  const e = await findEvent(a);
  if (b === "skip" && ctx.path.length === 3) {
    const manager = requireManager(ctx, e);
    const { date } = await body(ctx.req, z.object({ date: z.string().length(10) }).strict());
    assert(e.status !== "CANCELED" && occursOn(e, date), 400, "Choose a scheduled date in the event time zone.");
    await db.$transaction(async tx => {
      const result = await tx.eventExclusion.createMany({ data: [{ eventId: e.id, day: new Date(date) }], skipDuplicates: true });
      if (!result.count) return;
      await tx.event.update({ where: { id: e.id }, data: { updatedAt: new Date() } });
      await tx.auditLog.create({ data: { action: "event.skip", actorId: manager.id, targetId: e.id } });
    });
    return ok({ date });
  }
  if (b === "update" && !c) return updateEvent(ctx, e);
  if (b === "cancel" && !c) return cancelEvent(ctx, e);
  if (b === "invite" && !c) return inviteUsers(ctx, e);
  if (b === "check-in" && !c) return checkIn(ctx, e);
  if (b === "invite-link" && !c) {
    requireManager(ctx, e);
    assert(e.visibility !== "PUBLIC", 400, "Public events do not need an invite link.");
    const raw = token();
    await db.event.update({ where: { id: e.id }, data: { inviteToken: hash(raw) } });
    return ok({ inviteUrl: `/events/${e.slug}?invite=${raw}` });
  }
  if (b === "moderate" && !c) {
    const u = admin(ctx);
    requirePermission(u, "listings.manage");
    const { status, reason } = await body(ctx.req, z.object({ status: z.enum(["PUBLISHED", "REJECTED"]), reason: z.string().max(500).default("") }));
    await db.event.update({ where: { id: e.id }, data: { status } });
    await audit(u.id, `event.moderate.${status.toLowerCase()}`, e.id, reason);
    if (e.createdById) await notify([e.createdById], "event.moderated", status === "PUBLISHED" ? `${e.title} was approved and is now live.` : `${e.title} was not approved.${reason ? " " + reason : ""}`, `/events/${e.slug}`);
    return ok({ status });
  }
  if (b === "rsvps" && c && (d === "approve" || d === "decline") && ctx.path.length === 5) return decideRequest(ctx, e, c, d);
  return null;
};

