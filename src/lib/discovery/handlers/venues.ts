import { requirePermission } from "@/lib/admin/permissions";
// Venues API (Phase 8).
//   GET  venues                       list/map (city, lat/lng radius, bbox, category, openNow, price, rating, maxKm from centre, q, adult, sort, cursor)
//   GET  venues/favorites             my saved venues
//   GET  venues/claims                admin: pending claim requests
//   GET  venues/:slug                 detail (hours, events, reviews, nearby, favorite state)
//   POST venues                       submit (PENDING_REVIEW unless admin)
//   POST venues/:id/update            claimed owner or admin
//   POST venues/:id/favorite          toggle SavedItem VENUE
//   POST venues/:id/reviews           create/edit own review (1-5)
//   POST venues/:id/reviews/mine/delete
//   POST venues/:id/reviews/:rid/remove   admin
//   POST venues/:id/claim             request ownership (audit + admin notification)
//   POST venues/:id/claim/approve|reject  admin
//   POST venues/:id/status            admin moderation (ACTIVE | HIDDEN | REJECTED)
import { setting } from "@/lib/platform-settings";
import { readCredit } from "@/lib/media/covers";
import { venueAutoDescription } from "@/lib/seo-descriptions";
import { Prisma, type User, type VenueCategory } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { resolveCitySlug } from "./geo";
import { HttpError, assert, audit, rateLimit } from "@/lib/security";
import { admin, body, httpUrl, ok, q, qFloat, qInt, signedIn, slugify, type Ctx, type Handler } from "../http";
import { distanceKm, idsInBox, idsNear, validBox, validNear } from "../geo";
import { ADULT_VENUE_CATEGORIES, VENUE_CATEGORIES } from "../taxonomy";
import { decodeOffset, encodeOffset } from "../events-dates";
import { describeWeek, isOpenAt } from "../venues-hours";
import { blockedIds, eventCard, eventCardInclude, isAdminUser, isBlockedPair, notify, notifyAdmins, personSelect, rsvpCounts } from "../events-data";

const CATEGORY_KEYS = VENUE_CATEGORIES.map(([k]) => k) as [VenueCategory, ...VenueCategory[]];
const isAdultCategory = (c: string) => (ADULT_VENUE_CATEGORIES as readonly string[]).includes(c);
const RESERVED = new Set(["favorites", "claims", "new"]);

const venueSelect = {
  id: true,
  slug: true,
  name: true,
  category: true,
  tags: true,
  address: true,
  lat: true,
  lng: true,
  priceLevel: true,
  ratingAvg: true,
  ratingCount: true,
  imageUrl: true,
  adultOnly: true,
  openingHours: true,
  status: true,
  sourceKey: true,
  attribution: true,
  neighborhood: { select: { name: true } },
  city: { select: { slug: true, name: true, timezone: true, lat: true, lng: true } },
} satisfies Prisma.VenueSelect;
type VenueRow = Prisma.VenueGetPayload<{ select: typeof venueSelect }>;

function venueItem(v: VenueRow, now: Date, distance?: number) {
  const open = isOpenAt(v.openingHours, now, v.city.timezone);
  return {
    id: v.id,
    slug: v.slug,
    name: v.name,
    category: v.category,
    tags: v.tags,
    address: v.address,
    lat: v.lat,
    lng: v.lng,
    priceLevel: v.priceLevel,
    ratingAvg: Math.round(v.ratingAvg * 10) / 10,
    ratingCount: v.ratingCount,
    imageUrl: v.imageUrl,
    adultOnly: v.adultOnly,
    status: v.status,
    openNow: open,
    neighborhood: v.neighborhood?.name ?? null,
    city: { slug: v.city.slug, name: v.city.name },
    distanceKm: distance !== undefined ? Math.round(distance * 10) / 10 : null,
    source: v.sourceKey ? { kind: "imported" as const, label: v.attribution || `Imported from ${v.sourceKey}` } : { kind: "user" as const, label: "User-submitted" },
  };
}

const adultOk = (ctx: Ctx) => q(ctx, "adult", 2) === "1" && !!ctx.user;

async function listVenues(ctx: Ctx) {
  const citySlug = q(ctx, "city", 120);
  const city = citySlug ? await db.city.findUnique({ where: { slug: (await resolveCitySlug(citySlug)) ?? citySlug }, select: { id: true, lat: true, lng: true } }) : null;
  if (citySlug && !city) throw new HttpError(404, "City not found.");
  const where: Prisma.VenueWhereInput[] = [{ status: "ACTIVE" }];
  // Map viewport (PostGIS). A viewport replaces the city filter, so panning past the city edge keeps showing places.
  const box = validBox(...(["minLat", "minLng", "maxLat", "maxLng"].map((k) => qFloat(ctx, k)) as [number?, number?, number?, number?]));
  if (box) where.push({ id: { in: await idsInBox("Venue", box) } });
  else if (city) where.push({ cityId: city.id });
  if (!adultOk(ctx)) where.push({ adultOnly: false, category: { notIn: [...ADULT_VENUE_CATEGORIES] } });
  const cats = (q(ctx, "category", 300) ?? "").split(",").filter((c) => (CATEGORY_KEYS as string[]).includes(c)) as VenueCategory[];
  if (cats.length) where.push({ category: { in: cats } });
  const prices = (q(ctx, "price", 20) ?? "").split(",").map(Number).filter((n) => n >= 1 && n <= 4);
  if (prices.length) where.push({ priceLevel: { in: prices } });
  const rating = qFloat(ctx, "rating");
  if (rating !== undefined && rating > 0) where.push({ ratingAvg: { gte: Math.min(5, rating) }, ratingCount: { gt: 0 } });
  const text = q(ctx, "q", 100)?.trim();
  if (text) where.push({ OR: [{ name: { contains: text, mode: "insensitive" } }, { address: { contains: text, mode: "insensitive" } }, { tags: { has: text.toLowerCase() } }] });

  // Distance: from explicit lat/lng, otherwise from the city centre (maxKm filter or distance sort).
  const sort = (["rating", "distance", "name"] as const).find((s) => s === q(ctx, "sort", 20)) ?? "rating";
  const maxKm = qFloat(ctx, "maxKm");
  let near = validNear(qFloat(ctx, "lat"), qFloat(ctx, "lng"), maxKm ?? qFloat(ctx, "radiusKm"));
  if (!near && city && (maxKm !== undefined || sort === "distance")) near = validNear(city.lat, city.lng, maxKm ?? 50);
  let distance: Map<string, number> | null = null;
  if (near) {
    const rows = await idsNear("Venue", near, 2000);
    distance = new Map(rows.map((r) => [r.id, r.distance_m / 1000]));
    where.push({ id: { in: rows.map((r) => r.id) } });
  }
  const orderBy: Prisma.VenueOrderByWithRelationInput[] = sort === "name" ? [{ name: "asc" }] : [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { name: "asc" }];
  const rows = await db.venue.findMany({ where: { AND: where }, select: venueSelect, orderBy, take: 1000 });
  const now = new Date();
  let items = rows.map((v) => venueItem(v, now, distance?.get(v.id)));
  const hasReviews = items.some((v) => v.ratingCount > 0);
  if (sort === "rating" && !hasReviews) items.sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
  if (q(ctx, "openNow", 5) === "1") items = items.filter((v) => v.openNow === true);
  if (sort === "distance" && distance) items.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  const offset = decodeOffset(q(ctx, "cursor", 20));
  const limit = qInt(ctx, "limit", 30, 1, 200);
  return ok({
    items: items.slice(offset, offset + limit),
    total: items.length,
    nextCursor: items.length > offset + limit ? encodeOffset(offset + limit) : null,
    center: city ? { lat: city.lat, lng: city.lng } : near ? { lat: near.lat, lng: near.lng } : null,
  });
}

async function findVenue(key: string) {
  const v = await db.venue.findFirst({ where: { OR: [{ id: key }, { slug: key }] } });
  if (!v) throw new HttpError(404, "Venue not found.");
  return v;
}

async function submittedBy(venueId: string, userId: string) {
  return !!(await db.auditLog.findFirst({ where: { action: "venue.submit", targetId: venueId, actorId: userId }, select: { id: true } }));
}

async function venueDetail(ctx: Ctx, key: string) {
  const u = ctx.user;
  const base = await findVenue(key);
  const mine = !!u && (isAdminUser(u) || base.claimedById === u.id || (base.status === "PENDING_REVIEW" && (await submittedBy(base.id, u.id))));
  if (base.status !== "ACTIVE" && !mine) throw new HttpError(404, "Venue not found.");
  if ((base.adultOnly || isAdultCategory(base.category)) && !mine && !adultOk(ctx))
    throw new HttpError(403, u ? "This venue is 18+. Turn on 18+ content to view it." : "This venue is 18+. Sign in and turn on 18+ content to view it.");
  const v = await db.venue.findUniqueOrThrow({ where: { id: base.id }, select: { ...venueSelect, description: true, website: true, phone: true, claimedById: true, imageCredit: true } });
  const now = new Date();
  const blocked = await blockedIds(u?.id);
  const [events, reviews, myReview, fav, favCount, nearRows, claimPending] = await Promise.all([
    db.event.findMany({
      where: { venueId: v.id, status: "PUBLISHED", visibility: "PUBLIC", startsAt: { gte: new Date(now.getTime() - 4 * 3600000) }, ...(adultOk(ctx) ? {} : { isAdult: false }), ...(blocked.length ? { OR: [{ createdById: null }, { createdById: { notIn: blocked } }] } : {}) },
      include: eventCardInclude,
      orderBy: { startsAt: "asc" },
      take: 20,
    }),
    db.venueReview.findMany({
      where: { venueId: v.id, removed: false, user: { suspended: false }, ...(blocked.length ? { userId: { notIn: blocked } } : {}) },
      select: { id: true, rating: true, body: true, createdAt: true, updatedAt: true, user: { select: personSelect } },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    u ? db.venueReview.findUnique({ where: { venueId_userId: { venueId: v.id, userId: u.id } }, select: { id: true, rating: true, body: true, removed: true } }) : null,
    u ? db.savedItem.findUnique({ where: { userId_targetType_targetId: { userId: u.id, targetType: "VENUE", targetId: v.id } }, select: { id: true } }) : null,
    db.savedItem.count({ where: { targetType: "VENUE", targetId: v.id } }),
    idsNear("Venue", { lat: v.lat, lng: v.lng, radiusKm: 3 }, 40),
    u ? db.auditLog.findFirst({ where: { action: "venue.claim.request", targetId: v.id, actorId: u.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }) : null,
  ]);
  const nearDist = new Map(nearRows.map((r) => [r.id, r.distance_m / 1000]));
  const nearby = await db.venue.findMany({
    where: { id: { in: nearRows.map((r) => r.id).filter((id) => id !== v.id) }, status: "ACTIVE", ...(adultOk(ctx) ? {} : { adultOnly: false, category: { notIn: [...ADULT_VENUE_CATEGORIES] } }) },
    select: venueSelect,
  });
  const decided = claimPending ? await db.auditLog.findFirst({ where: { action: { in: ["venue.claim.approve", "venue.claim.reject"] }, targetId: v.id, detail: { contains: u!.id }, createdAt: { gt: claimPending.createdAt } }, select: { action: true } }) : null;
  const counts = await rsvpCounts(events.map((e) => e.id));
  return ok({
    ...venueItem(v, now),
    imageCredit: readCredit(v.imageCredit),
    description: v.description,
    // Facts-only text shown when the listing has no description (SEO: no thin pages; nothing invented).
    autoDescription: v.description.trim()
      ? ""
      : venueAutoDescription({
          name: v.name,
          category: v.category,
          address: v.address,
          neighbourhood: v.neighborhood?.name,
          city: v.city.name,
          openingHours: v.openingHours,
          priceLevel: v.priceLevel,
          ratingAvg: v.ratingAvg,
          ratingCount: v.ratingCount,
          upcomingEvents: events.filter((e) => e.startsAt >= now).length,
          nextEvent: events.find((e) => e.startsAt >= now) ?? null,
        }),
    website: v.website,
    phone: v.phone,
    openingHours: v.openingHours,
    hours: describeWeek(v.openingHours),
    timezone: v.city.timezone,
    directions: { osm: `https://www.openstreetmap.org/directions?to=${v.lat},${v.lng}`, geo: `geo:${v.lat},${v.lng}` },
    events: events.map((e) => eventCard(e, counts.get(e.id))),
    reviews: reviews.map((r) => ({ ...r, mine: r.user.id === u?.id })),
    myReview,
    favorited: !!fav,
    favorites: favCount,
    nearby: nearby
      .map((n) => venueItem(n, now, nearDist.get(n.id)))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
      .slice(0, 8),
    claimed: !!v.claimedById,
    claimedByMe: !!u && v.claimedById === u.id,
    claimPending: !!claimPending && !decided && v.claimedById !== u?.id,
    canEdit: !!u && (isAdminUser(u) || v.claimedById === u.id),
    isAdmin: isAdminUser(u),
  });
}

const venueInput = z.object({
  name: z.string().trim().min(2).max(140),
  category: z.enum(CATEGORY_KEYS),
  city: z.string().min(1).max(120),
  description: z.string().max(4000).default(""),
  address: z.string().trim().max(300).default(""),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  website: httpUrl.default(""),
  phone: z.string().trim().max(40).regex(/^[+0-9 ()\-./]*$/, "Use digits, spaces and + ( ) - only.").default(""),
  openingHours: z.string().trim().max(500).default(""),
  priceLevel: z.number().int().min(1).max(4).nullable().optional(),
  imageUrl: httpUrl.default(""),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(12).default([]),
  adultOnly: z.boolean().default(false),
});

async function venueData(input: z.infer<typeof venueInput>) {
  const city = await db.city.findUnique({ where: { slug: input.city }, select: { id: true, lat: true, lng: true } });
  assert(city, 400, "Choose a valid city.");
  assert(distanceKm(city, input) <= 150, 400, "The map pin must be within 150 km of the chosen city.");
  const { city: _c, ...rest } = input;
  return { ...rest, tags: [...new Set(input.tags)], priceLevel: input.priceLevel ?? null, adultOnly: input.adultOnly || isAdultCategory(input.category), cityId: city.id };
}

async function recomputeRating(venueId: string) {
  const agg = await db.venueReview.aggregate({ where: { venueId, removed: false }, _avg: { rating: true }, _count: { _all: true } });
  await db.venue.update({ where: { id: venueId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count._all } });
}

function canEditVenue(u: User, v: { claimedById: string | null }) {
  return isAdminUser(u) || v.claimedById === u.id;
}

async function pendingClaims() {
  const reqs = await db.auditLog.findMany({ where: { action: "venue.claim.request" }, orderBy: { createdAt: "desc" }, take: 300, include: { actor: { select: personSelect } } });
  const decisions = await db.auditLog.findMany({ where: { action: { in: ["venue.claim.approve", "venue.claim.reject"] }, targetId: { in: reqs.map((r) => r.targetId) } }, select: { targetId: true, detail: true, createdAt: true } });
  const venues = await db.venue.findMany({ where: { id: { in: reqs.map((r) => r.targetId) } }, select: { id: true, slug: true, name: true, claimedById: true } });
  const vm = new Map(venues.map((v) => [v.id, v]));
  return reqs
    .filter((r) => r.actorId && !decisions.some((d) => d.targetId === r.targetId && d.detail.includes(r.actorId!) && d.createdAt > r.createdAt) && vm.get(r.targetId)?.claimedById !== r.actorId)
    .map((r) => {
      let message = "";
      try {
        message = (JSON.parse(r.detail) as { message?: string }).message ?? "";
      } catch {}
      return { venue: vm.get(r.targetId) ?? null, user: r.actor, message, requestedAt: r.createdAt };
    });
}

export const venuesHandler: Handler = async (ctx) => {
  const [head, a, b, c, d] = ctx.path;
  if (head !== "venues") return null;
  if (ctx.method === "GET") {
    if (!a) return listVenues(ctx);
    if (a === "favorites" && !b) {
      const u = signedIn(ctx);
      const saved = await db.savedItem.findMany({ where: { userId: u.id, targetType: "VENUE" }, orderBy: { createdAt: "desc" }, take: 200, select: { targetId: true } });
      const rows = await db.venue.findMany({ where: { id: { in: saved.map((s) => s.targetId) }, status: "ACTIVE" }, select: venueSelect });
      const order = new Map(saved.map((s, i) => [s.targetId, i]));
      const now = new Date();
      return ok(rows.sort((x, y) => order.get(x.id)! - order.get(y.id)!).map((v) => venueItem(v, now)));
    }
    if (a === "claims" && !b) {
      admin(ctx);
      return ok(await pendingClaims());
    }
    if (RESERVED.has(a)) return null;
    if (!b) return venueDetail(ctx, a);
    return null;
  }

  // POST
  if (!a) {
    const u = signedIn(ctx);
    await rateLimit(`venue-submit:${u.id}`, 10, 3600);
    const data = await venueData(await body(ctx.req, venueInput));
    const status = isAdminUser(u) || !(await setting("venues.requireReview", true)) ? "ACTIVE" : "PENDING_REVIEW";
    const v = await db.venue.create({ data: { ...data, slug: slugify(data.name), status } });
    await audit(u.id, "venue.submit", v.id, status);
    if (status === "PENDING_REVIEW") await notifyAdmins("venue.review", `New venue awaiting review: ${v.name}`, `/admin/moderation?venue=${v.id}`);
    return ok({ id: v.id, slug: v.slug, status }, 201);
  }
  if (RESERVED.has(a)) return null;
  const v = await findVenue(a);
  const u = signedIn(ctx);

  if (b === "update" && !c) {
    assert(canEditVenue(u, v), 403, "Only the venue's verified owner or an administrator can edit it.");
    const data = await venueData(await body(ctx.req, venueInput));
    await db.venue.update({ where: { id: v.id }, data });
    await audit(u.id, "venue.update", v.id);
    return ok({ id: v.id, slug: v.slug });
  }

  if (b === "status" && !c) {
    const adm = admin(ctx);
    requirePermission(adm, "listings.manage");
    const { status, reason } = await body(ctx.req, z.object({ status: z.enum(["ACTIVE", "HIDDEN", "REJECTED"]), reason: z.string().max(500).default("") }));
    await db.venue.update({ where: { id: v.id }, data: { status } });
    await audit(adm.id, `venue.status.${status.toLowerCase()}`, v.id, reason);
    const submitter = await db.auditLog.findFirst({ where: { action: "venue.submit", targetId: v.id }, select: { actorId: true } });
    if (submitter?.actorId && v.status === "PENDING_REVIEW")
      await notify([submitter.actorId], "venue.moderated", status === "ACTIVE" ? `${v.name} was approved and is now listed.` : `${v.name} was not approved.${reason ? " " + reason : ""}`, `/venues/${v.slug}`);
    return ok({ status });
  }

  // Interactions below require a visible venue.
  const visible = v.status === "ACTIVE" || canEditVenue(u, v);
  if (!visible) throw new HttpError(404, "Venue not found.");

  if (b === "favorite" && !c) {
    const where = { userId_targetType_targetId: { userId: u.id, targetType: "VENUE", targetId: v.id } };
    const existing = await db.savedItem.findUnique({ where });
    if (existing) await db.savedItem.deleteMany({ where: where.userId_targetType_targetId });
    else await db.savedItem.createMany({ data: [where.userId_targetType_targetId], skipDuplicates: true });
    return ok({ favorited: !existing });
  }

  if (b === "reviews") {
    if (!c) {
      await rateLimit(`venue-review:${u.id}`, 20, 3600);
      assert(v.status === "ACTIVE", 400, "Reviews open once the venue is approved.");
      const input = await body(ctx.req, z.object({ rating: z.number().int().min(1).max(5), body: z.string().trim().max(3000).default("") }));
      const existing = await db.venueReview.findUnique({ where: { venueId_userId: { venueId: v.id, userId: u.id } } });
      assert(!existing?.removed, 403, "Your review was removed by a moderator and cannot be edited.");
      await db.venueReview.upsert({ where: { venueId_userId: { venueId: v.id, userId: u.id } }, update: input, create: { ...input, venueId: v.id, userId: u.id } });
      await recomputeRating(v.id);
      if (!existing && v.claimedById && v.claimedById !== u.id && !(await isBlockedPair(u.id, v.claimedById))) await notify([v.claimedById], "venue.review", `${u.name} reviewed ${v.name} (${input.rating}/5).`, `/venues/${v.slug}`);
      return ok({ ok: true }, existing ? 200 : 201);
    }
    if (c === "mine" && d === "delete") {
      const r = await db.venueReview.findUnique({ where: { venueId_userId: { venueId: v.id, userId: u.id } } });
      assert(r && !r.removed, 404, "You have not reviewed this venue.");
      await db.venueReview.delete({ where: { id: r.id } });
      await recomputeRating(v.id);
      return ok({ ok: true });
    }
    if (d === "remove") {
      const adm = admin(ctx);
    requirePermission(adm, "listings.manage");
      const r = await db.venueReview.findFirst({ where: { id: c, venueId: v.id } });
      assert(r, 404, "Review not found.");
      await db.venueReview.update({ where: { id: r.id }, data: { removed: true } });
      await recomputeRating(v.id);
      await audit(adm.id, "venue.review.remove", r.id, v.id);
      await notify([r.userId], "venue.review.removed", `Your review of ${v.name} was removed by a moderator.`, `/venues/${v.slug}`);
      return ok({ ok: true });
    }
    return null;
  }

  if (b === "claim") {
    if (!c) {
      await rateLimit(`venue-claim:${u.id}`, 5, 3600);
      assert(!v.claimedById, 400, "This venue has already been claimed.");
      const { message } = await body(ctx.req, z.object({ message: z.string().trim().min(10, "Tell us how you're connected to this venue (10+ characters).").max(1000) }));
      const prior = await db.auditLog.findFirst({ where: { action: "venue.claim.request", targetId: v.id, actorId: u.id, createdAt: { gt: new Date(Date.now() - 7 * 86400000) } } });
      assert(!prior, 409, "You already have a pending claim for this venue.");
      await audit(u.id, "venue.claim.request", v.id, JSON.stringify({ message }));
      await notifyAdmins("venue.claim", `${u.name} (@${u.username}) asked to claim ${v.name}.`, `/admin/moderation?venueClaim=${v.id}`);
      return ok({ pending: true }, 201);
    }
    if ((c === "approve" || c === "reject") && !d) {
      const adm = admin(ctx);
    requirePermission(adm, "listings.manage");
      const { userId } = await body(ctx.req, z.object({ userId: z.string().min(1).max(100) }));
      const req = await db.auditLog.findFirst({ where: { action: "venue.claim.request", targetId: v.id, actorId: userId } });
      assert(req, 404, "No claim request from this user.");
      if (c === "approve") {
        const updated = await db.venue.updateMany({ where: { id: v.id, claimedById: null }, data: { claimedById: userId } });
        assert(updated.count, 409, "This venue has already been claimed.");
      }
      await audit(adm.id, `venue.claim.${c}`, v.id, JSON.stringify({ userId }));
      await notify([userId], `venue.claim.${c}`, c === "approve" ? `Your claim for ${v.name} was approved. You can now edit the listing.` : `Your claim for ${v.name} was not approved.`, `/venues/${v.slug}`);
      return ok({ ok: true });
    }
    return null;
  }
  return null;
};
