// Persistence of normalized records: upsert Venue / Event / City with sourceKey + attribution and keep the
// SourceRecord (sourceId+externalId → entity, contentHash) in step. Admin moderation state (status) is never
// overwritten by a re-import.
import { assertAllowedText } from "@/lib/discovery/admin-moderation";
import { notify } from "@/lib/discovery/events-data";
import { ACTIVE_STATUSES, editNeedsReview, submissionStatus } from "@/lib/discovery/events-rules";
import { db } from "@/lib/db";
import { slugify } from "@/lib/discovery/http";
import { idsNear } from "@/lib/discovery/geo";
import { classifyChange, contentHash, type Change } from "./hash";
import { checkEventDuplicates, checkVenueDuplicates } from "./dedupe";
import { EXACT_DUPLICATE } from "./merge";
import { linkEventVenue, newLinkCtx, type LinkCtx } from "./venue-link";
import type { Normalized, NormalizedCity, NormalizedEvent, NormalizedVenue } from "./types";

type CityRef = { id: string; slug: string; timezone: string; countryCode: string };
export type PersistCtx = {
  sourceId: string;
  sourceKey: string;
  attribution: string;
  cityCache: Map<string, CityRef | null>;
  defaultCity?: CityRef | null;
  /** Venue matcher state (per-city venue index); created lazily. */
  link?: LinkCtx;
  /** A calendar a member connected: events belong to them and follow the same rules as events they type in. */
  owner?: { id: string; organizerId: string | null; reviewAll: boolean; pending: number };
};
export type PersistResult = { change: Change; entityId: string; duplicates: number };

const cityFields = { id: true, slug: true, timezone: true, countryCode: true } as const;

export async function resolveCity(ctx: PersistCtx, hint: string | undefined, lat: number | null | undefined, lng: number | null | undefined) {
  if (hint) {
    const k = `slug:${hint}`;
    if (!ctx.cityCache.has(k)) ctx.cityCache.set(k, await db.city.findUnique({ where: { slug: hint }, select: cityFields }));
    const c = ctx.cityCache.get(k);
    if (c) return c;
  }
  if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
    const k = `pt:${lat.toFixed(2)},${lng.toFixed(2)}`;
    if (!ctx.cityCache.has(k)) {
      const [near] = await idsNear("City", { lat, lng, radiusKm: 50 }, 1);
      ctx.cityCache.set(k, near ? await db.city.findUnique({ where: { id: near.id }, select: cityFields }) : null);
    }
    const c = ctx.cityCache.get(k);
    if (c) return c;
  }
  return ctx.defaultCity ?? null;
}

async function existing(ctx: PersistCtx, externalId: string) {
  return db.sourceRecord.findUnique({ where: { sourceId_externalId: { sourceId: ctx.sourceId, externalId } } });
}
async function saveRecord(ctx: PersistCtx, externalId: string, entityType: string, entityId: string, hash: string) {
  await db.sourceRecord.upsert({
    where: { sourceId_externalId: { sourceId: ctx.sourceId, externalId } },
    create: { sourceId: ctx.sourceId, externalId, entityType, entityId, contentHash: hash },
    update: { entityId, entityType, contentHash: hash, lastSeenAt: new Date() },
  });
}

export async function persist(ctx: PersistCtx, rec: Normalized): Promise<PersistResult> {
  if (rec.kind === "VENUE") return persistVenue(ctx, rec);
  if (rec.kind === "EVENT") return persistEvent(ctx, rec);
  return persistCity(ctx, rec);
}

async function persistVenue(ctx: PersistCtx, v: NormalizedVenue): Promise<PersistResult> {
  const hash = contentHash(v);
  const prev = await existing(ctx, v.externalId);
  const ent = prev ? await db.venue.findUnique({ where: { id: prev.entityId }, select: { id: true } }) : null;
  const change = classifyChange(prev?.contentHash, hash, !!prev && !ent);
  if (change === "unchanged") {
    await db.sourceRecord.update({ where: { id: prev!.id }, data: { lastSeenAt: new Date() } });
    return { change, entityId: prev!.entityId, duplicates: 0 };
  }
  const city = await resolveCity(ctx, v.citySlug, v.lat, v.lng);
  if (!city) throw new Error("No city within 50 km and no valid city hint.");
  const data = {
    name: v.name,
    category: v.category,
    tags: v.tags,
    description: v.description,
    cityId: city.id,
    address: v.address,
    lat: v.lat,
    lng: v.lng,
    website: v.website,
    phone: v.phone,
    openingHours: v.openingHours,
    adultOnly: v.adultOnly,
    sourceKey: ctx.sourceKey,
    attribution: ctx.attribution,
  };
  let id: string;
  let duplicates = 0;
  if (change === "updated") {
    id = (await db.venue.update({ where: { id: prev!.entityId }, data, select: { id: true } })).id;
  } else {
    id = (await db.venue.create({ data: { ...data, slug: slugify(v.name) }, select: { id: true } })).id;
  }
  await saveRecord(ctx, v.externalId, "VENUE", id, hash);
  if (change === "created") duplicates = await checkVenueDuplicates({ id, name: v.name, lat: v.lat, lng: v.lng, sourceKey: ctx.sourceKey });
  return { change, entityId: id, duplicates };
}

/** Same notice guests get when an organiser edits the time or place by hand. */
async function tellGuestsAboutMove(before: { id: string; slug: string; startsAt: Date; venueName: string; status: string }, after: { title: string; startsAt: Date; venueName: string }) {
  const changed = [+before.startsAt !== +after.startsAt && "time", before.venueName !== after.venueName && "place"].filter(Boolean).join(" and ");
  if (!changed || before.status !== "PUBLISHED" || +after.startsAt < Date.now()) return;
  const guests = await db.eventRsvp.findMany({ where: { eventId: before.id, status: { in: ACTIVE_STATUSES } }, select: { userId: true } });
  await notify(guests.map((g) => g.userId), "event.changed", `${after.title} has a new ${changed}. Check the details.`, `/events/${before.slug}`);
}

/** Content hash of a record whose event left the calendar and was cancelled for that reason. */
export const VANISHED = "vanished";

/** A copy hidden by mergeExactDuplicates whose source has now given it another title or time. */
async function noLongerDuplicate(current: { id: string; status: string; title: string; startsAt: Date }, next: NormalizedEvent) {
  if (current.status !== "REJECTED" || (current.title === next.title && +current.startsAt === +next.startsAt)) return false;
  return !!(await db.duplicateCandidate.findFirst({ where: { entityType: "EVENT", duplicateId: current.id, status: "MERGED", reason: EXACT_DUPLICATE }, select: { id: true } }));
}

async function persistEvent(ctx: PersistCtx, e: NormalizedEvent): Promise<PersistResult> {
  const hash = contentHash(e);
  const prev = await existing(ctx, e.externalId);
  const ent = prev ? await db.event.findUnique({ where: { id: prev.entityId }, select: { id: true } }) : null;
  const change = classifyChange(prev?.contentHash, hash, !!prev && !ent);
  if (change === "unchanged") {
    await db.sourceRecord.update({ where: { id: prev!.id }, data: { lastSeenAt: new Date() } });
    return { change, entityId: prev!.entityId, duplicates: 0 };
  }
  if (ctx.owner) await assertAllowedText(e.title, e.description, e.venueName);
  const city = await resolveCity(ctx, e.citySlug, e.lat, e.lng);
  if (!city) throw new Error("No city within 50 km and no valid city hint.");
  ctx.link ??= newLinkCtx({ matchOnly: !!ctx.owner, sourceKey: ctx.sourceKey, attribution: ctx.attribution, sourceId: ctx.sourceId });
  const linked = await linkEventVenue(ctx.link, city.id, {
    venueName: e.venueName,
    address: e.address,
    lat: e.lat,
    lng: e.lng,
    sourceVenueId: e.venueExternalId,
    category: e.category,
  });
  const venueId = linked.kind === "unlinked" ? null : linked.venueId;
  const data = {
    title: e.title,
    description: e.description,
    category: e.category,
    genres: e.genres,
    tags: e.tags,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    timezone: e.timezone || city.timezone,
    cityId: city.id,
    // Only set when matched, so a re-import never clears a venue an admin linked by hand.
    ...(venueId ? { venueId } : {}),
    venueName: e.venueName,
    address: e.address,
    lat: e.lat,
    lng: e.lng,
    priceMinCents: e.priceMinCents,
    priceMaxCents: e.priceMaxCents,
    ...(e.currency ? { currency: e.currency } : {}),
    isFree: e.isFree,
    ticketUrl: e.ticketUrl,
    imageUrl: e.imageUrl,
    isAdult: e.isAdult,
    recurrence: e.recurrence,
    externalUrl: e.externalUrl,
    sourceKey: ctx.sourceKey,
    attribution: ctx.attribution,
  };
  let id: string;
  let duplicates = 0;
  if (change === "updated") {
    const current = await db.event.findUnique({ where: { id: prev!.entityId } });
    const before = ctx.owner ? current : null;
    const separate = !ctx.owner && !!current && (await noLongerDuplicate(current, e));
    const review = !!ctx.owner && before?.status === "PUBLISHED" && editNeedsReview(before, { ...data, visibility: before.visibility }, false, ctx.owner.reviewAll);
    const back = prev!.contentHash === VANISHED && before?.status === "CANCELED";
    if (review) ctx.owner!.pending++;
    id = (await db.event.update({ where: { id: prev!.entityId }, data: { ...data, ...(separate ? { status: "PUBLISHED" as const } : review ? { status: "PENDING_REVIEW" as const } : back ? { status: submissionStatus({ isAdult: e.isAdult, category: e.category, visibility: "PUBLIC" }, false, ctx.owner!.reviewAll) } : {}) }, select: { id: true } })).id;
    if (before) await tellGuestsAboutMove(before, data);
  } else {
    const status = ctx.owner ? submissionStatus({ isAdult: e.isAdult, category: e.category, visibility: "PUBLIC" }, false, ctx.owner.reviewAll) : "PUBLISHED";
    if (ctx.owner && status === "PENDING_REVIEW") ctx.owner.pending++;
    id = (await db.event.create({ data: { ...data, ...(ctx.owner ? { createdById: ctx.owner.id, organizerId: ctx.owner.organizerId } : {}), slug: slugify(e.title), visibility: "PUBLIC", status }, select: { id: true } })).id;
  }
  await saveRecord(ctx, e.externalId, "EVENT", id, hash);
  if (change === "created")
    duplicates = await checkEventDuplicates({ id, title: e.title, startsAt: e.startsAt, cityId: city.id, venueId, sourceKey: ctx.sourceKey });
  return { change, entityId: id, duplicates };
}

/** City slug: asciiname-countrycode; on collision append the admin1 code, then the GeoNames id. */
export async function citySlug(c: { asciiName: string; countryCode: string; admin1Code?: string; geonamesId: number }) {
  const base = slugify(`${c.asciiName} ${c.countryCode}`, false);
  const tries = [base, c.admin1Code ? slugify(`${c.asciiName} ${c.admin1Code} ${c.countryCode}`, false) : null, `${base}-${c.geonamesId}`];
  for (const s of tries) {
    if (!s) continue;
    const hit = await db.city.findUnique({ where: { slug: s }, select: { geonamesId: true } });
    if (!hit || hit.geonamesId === c.geonamesId) return s;
  }
  return `${base}-${c.geonamesId}`;
}

const regionCache = new Map<string, string | null>();
async function regionId(countryCode: string, code?: string) {
  if (!code) return null;
  const k = `${countryCode}.${code}`;
  if (!regionCache.has(k))
    regionCache.set(k, (await db.region.findUnique({ where: { countryCode_code: { countryCode, code } }, select: { id: true } }))?.id ?? null);
  return regionCache.get(k)!;
}

async function persistCity(ctx: PersistCtx, c: NormalizedCity): Promise<PersistResult> {
  const hash = contentHash(c);
  const prev = await existing(ctx, c.externalId);
  const cur = await db.city.findUnique({ where: { geonamesId: c.geonamesId }, select: { id: true } });
  if (c.enrichOnly) {
    if (!cur) throw new Error(`City with GeoNames id ${c.geonamesId} not found (enrichment only).`);
    const change = classifyChange(prev?.contentHash, hash);
    if (change !== "unchanged")
      await db.city.update({
        where: { id: cur.id },
        data: { ...(c.wikidataId ? { wikidataId: c.wikidataId } : {}), ...(c.population ? { population: c.population } : {}) },
      });
    await saveRecord(ctx, c.externalId, "CITY", cur.id, hash);
    return { change, entityId: cur.id, duplicates: 0 };
  }
  const change = classifyChange(prev?.contentHash, hash, !cur);
  if (change === "unchanged" && cur) {
    await db.sourceRecord.update({ where: { id: prev!.id }, data: { lastSeenAt: new Date() } });
    return { change, entityId: cur.id, duplicates: 0 };
  }
  if (!c.name || !c.asciiName || !c.countryCode || c.lat === undefined || c.lng === undefined || !c.timezone)
    throw new Error("City record is missing required fields.");
  const data = {
    name: c.name,
    asciiName: c.asciiName,
    countryCode: c.countryCode,
    regionId: await regionId(c.countryCode, c.admin1Code),
    lat: c.lat,
    lng: c.lng,
    timezone: c.timezone,
    population: c.population ?? 0,
    sourceKey: ctx.sourceKey,
  };
  const id = cur
    ? (await db.city.update({ where: { id: cur.id }, data, select: { id: true } })).id
    : (await db.city.create({ data: { ...data, geonamesId: c.geonamesId, slug: await citySlug({ ...c, asciiName: c.asciiName, countryCode: c.countryCode }) }, select: { id: true } })).id;
  await saveRecord(ctx, c.externalId, "CITY", id, hash);
  return { change: cur ? (change === "created" ? "updated" : change) : "created", entityId: id, duplicates: 0 };
}
