// Event → Venue linking. Imported events carry raw venue info (name, address, lat/lng, sometimes a source venue
// id); this matches it to an existing Venue in the same city or, when there is enough data, creates one.
//
// Match order:
//   1. source venue id (SourceRecord sourceId + "venue:<id>", entityType VENUE)
//   2. normalized name in the same city AND within MATCH_RADIUS_M of the event coordinates
//   3. normalized name AND normalized address equal, same city
//   4. otherwise create a Venue when name + city + coordinates are present (Venue.lat/lng are required, so an
//      address alone is not enough to create one).
// The matching itself is pure (chooseVenueMatch) so it is unit-tested with fixtures; the DB layer keeps a per-city
// in-memory index of venues (loaded once per city) so imports and the backfill do not query per event.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { slugify } from "@/lib/discovery/http";
import { distanceKm } from "@/lib/discovery/geo";
import type { VenueCategoryValue } from "./types";

export const MATCH_RADIUS_M = 150;

export type VenueCandidate = { id: string; name: string; address: string; lat: number; lng: number };
export type EventVenueInput = {
  venueName: string;
  address: string;
  lat: number | null;
  lng: number | null;
  sourceVenueId?: string | null;
  category?: string;
};
export type MatchReason = "geo" | "address";
export type UnlinkedReason = "no-venue-name" | "placeholder-name" | "no-coordinates" | "no-city";
export type LinkOutcome =
  | { kind: "source"; venueId: string }
  | { kind: MatchReason; venueId: string }
  | { kind: "created"; venueId: string }
  | { kind: "unlinked"; reason: UnlinkedReason };

const PLACEHOLDER_NAMES = new Set([
  "online", "online event", "virtual", "virtual event", "tba", "tbc", "tbd", "to be announced", "to be confirmed",
  "various", "various venues", "various locations", "multiple venues", "several venues", "unknown", "n a", "na",
  "none", "venue", "location", "livestream", "zoom", "streaming", "en ligne", "a definir", "por determinar",
]);

/** Lowercase, strip accents and punctuation, "&" → "and", drop a leading article, collapse whitespace. */
export function normalizeVenueName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/&/g, " and ")
    .replace(/['’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(the|la|le|les|el|los|las|il|der|die|das) /, "")
    .replace(/\s+/g, " ");
}

/** Address normalization: same as names plus common street-type abbreviations folded. */
export function normalizeAddress(s: string): string {
  return normalizeVenueName(s)
    .replace(/\bstrasse\b/g, "str")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\broad\b/g, "rd")
    .replace(/\bboulevard\b/g, "blvd");
}

export const hasCoords = (e: { lat: number | null; lng: number | null }) =>
  e.lat !== null && e.lng !== null && Number.isFinite(e.lat) && Number.isFinite(e.lng) && !(e.lat === 0 && e.lng === 0);

export function usableName(name: string): UnlinkedReason | null {
  const n = normalizeVenueName(name);
  if (!n) return "no-venue-name";
  if (PLACEHOLDER_NAMES.has(n) || n.length < 2) return "placeholder-name";
  return null;
}

/** Pure matcher over candidates already scoped to the event's city. Returns the best match or null. */
export function chooseVenueMatch(e: EventVenueInput, candidates: VenueCandidate[]): { venueId: string; reason: MatchReason } | null {
  const name = normalizeVenueName(e.venueName);
  if (!name) return null;
  const sameName = candidates.filter((c) => normalizeVenueName(c.name) === name);
  if (!sameName.length) return null;
  if (hasCoords(e)) {
    let best: { c: VenueCandidate; d: number } | null = null;
    for (const c of sameName) {
      const d = distanceKm({ lat: e.lat!, lng: e.lng! }, c) * 1000;
      if (d <= MATCH_RADIUS_M && (!best || d < best.d)) best = { c, d };
    }
    if (best) return { venueId: best.c.id, reason: "geo" };
  }
  const addr = normalizeAddress(e.address);
  if (addr) {
    const hit = sameName.find((c) => normalizeAddress(c.address) === addr);
    if (hit) return { venueId: hit.id, reason: "address" };
  }
  return null;
}

export function venueCategoryFor(eventCategory?: string): VenueCategoryValue {
  if (!eventCategory) return "EVENT_SPACE";
  if (["concert", "festival", "techno", "dj-night"].includes(eventCategory)) return "MUSIC_VENUE";
  if (eventCategory === "nightlife") return "NIGHTCLUB";
  return "EVENT_SPACE";
}

/** Decide what to do for one event against an in-memory city index. Pure; used by both DB paths and tests. */
export function planLink(e: EventVenueInput, candidates: VenueCandidate[]): LinkOutcome | { kind: "create" } {
  const bad = usableName(e.venueName);
  if (bad) return { kind: "unlinked", reason: bad };
  const m = chooseVenueMatch(e, candidates);
  if (m) return { kind: m.reason, venueId: m.venueId };
  if (!hasCoords(e)) return { kind: "unlinked", reason: "no-coordinates" };
  return { kind: "create" };
}

// ---------------------------------------------------------------------------------------------------------------
// DB layer

export type LinkCtx = {
  /** Calendars members connect may link to an existing place, never add one: new places go through review. */
  matchOnly?: boolean;
  sourceKey: string | null;
  attribution: string;
  sourceId?: string | null;
  /** cityId → venues in that city (lazy). Shared across calls so created venues are reused within a run. */
  cityVenues: Map<string, VenueCandidate[]>;
  dryRun?: boolean;
};

export function newLinkCtx(p: Omit<LinkCtx, "cityVenues">): LinkCtx {
  return { ...p, cityVenues: new Map() };
}

async function cityIndex(ctx: LinkCtx, cityId: string) {
  let list = ctx.cityVenues.get(cityId);
  if (!list) {
    list = await db.venue.findMany({ where: { cityId }, select: { id: true, name: true, address: true, lat: true, lng: true } });
    ctx.cityVenues.set(cityId, list);
  }
  return list;
}

const sourceVenueKey = (id: string) => `venue:${id}`;

/** Resolve (and if needed create) the venue for an event. In dryRun, "created" carries a placeholder id. */
export async function linkEventVenue(ctx: LinkCtx, cityId: string | null, e: EventVenueInput): Promise<LinkOutcome> {
  if (e.sourceVenueId && ctx.sourceId) {
    const rec = await db.sourceRecord.findUnique({
      where: { sourceId_externalId: { sourceId: ctx.sourceId, externalId: sourceVenueKey(e.sourceVenueId) } },
      select: { entityId: true, entityType: true },
    });
    if (rec?.entityType === "VENUE" && (await db.venue.findUnique({ where: { id: rec.entityId }, select: { id: true } })))
      return { kind: "source", venueId: rec.entityId };
  }
  if (!cityId) return { kind: "unlinked", reason: "no-city" };
  const list = await cityIndex(ctx, cityId);
  const plan = planLink(e, list);
  if (plan.kind !== "create") return plan;
  if (ctx.matchOnly) return { kind: "unlinked", reason: "no-coordinates" };

  const cand: VenueCandidate = { id: "", name: e.venueName.slice(0, 200), address: e.address.slice(0, 400), lat: e.lat!, lng: e.lng! };
  if (ctx.dryRun) {
    cand.id = `dry:${list.length}:${cityId}`;
  } else {
    const data: Prisma.VenueUncheckedCreateInput = {
      slug: slugify(cand.name),
      name: cand.name,
      category: venueCategoryFor(e.category),
      cityId,
      address: cand.address,
      lat: cand.lat,
      lng: cand.lng,
      sourceKey: ctx.sourceKey,
      attribution: ctx.attribution,
    };
    cand.id = (await db.venue.create({ data, select: { id: true } })).id;
    if (e.sourceVenueId && ctx.sourceId) {
      const externalId = sourceVenueKey(e.sourceVenueId);
      await db.sourceRecord.upsert({
        where: { sourceId_externalId: { sourceId: ctx.sourceId, externalId } },
        create: { sourceId: ctx.sourceId, externalId, entityType: "VENUE", entityId: cand.id, contentHash: "" },
        update: { entityType: "VENUE", entityId: cand.id, lastSeenAt: new Date() },
      });
    }
  }
  list.push(cand);
  return { kind: "created", venueId: cand.id };
}
