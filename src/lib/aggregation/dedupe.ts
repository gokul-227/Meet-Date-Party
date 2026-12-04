// Cross-source duplicate detection. Exact duplicates are handled by SourceRecord (sourceId+externalId);
// this module finds likely duplicates from OTHER sources and records DuplicateCandidate rows for review.
// It never merges automatically.
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

/** pg_trgm-compatible trigram set: lowercase alphanumeric words, padded with two leading and one trailing space. */
export function trigrams(s: string): Set<string> {
  const out = new Set<string>();
  const words = s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const w of words) {
    const p = `  ${w} `;
    for (let i = 0; i + 3 <= p.length; i++) out.add(p.slice(i, i + 3));
  }
  return out;
}
export function similarity(a: string, b: string): number {
  const A = trigrams(a), B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export const VENUE_MAX_DISTANCE_M = 150;
export const VENUE_MIN_NAME_SIM = 0.45;
export const EVENT_WINDOW_MIN = 30;
export const EVENT_MIN_TITLE_SIM = 0.5;
export const CANDIDATE_THRESHOLD = 0.6;

/** 0..1: 70% name similarity, 30% proximity (linear to 0 at 150 m). Below the name floor or beyond 150 m: 0. */
export function venueDuplicateScore(nameSim: number, distanceM: number): number {
  if (nameSim < VENUE_MIN_NAME_SIM || distanceM > VENUE_MAX_DISTANCE_M) return 0;
  return Math.round((0.7 * nameSim + 0.3 * (1 - distanceM / VENUE_MAX_DISTANCE_M)) * 1000) / 1000;
}

/** 0..1: requires same venue or same city, start within ±30 min, title similarity ≥ 0.5. */
export function eventDuplicateScore(titleSim: number, minutesApart: number, sameVenue: boolean): number {
  if (titleSim < EVENT_MIN_TITLE_SIM || Math.abs(minutesApart) > EVENT_WINDOW_MIN) return 0;
  const time = 1 - Math.abs(minutesApart) / EVENT_WINDOW_MIN;
  return Math.round(Math.min(1, 0.65 * titleSim + 0.2 * time + (sameVenue ? 0.15 : 0.05)) * 1000) / 1000;
}

async function record(entityType: "VENUE" | "EVENT", primaryId: string, duplicateId: string, score: number, reason: string) {
  await db.duplicateCandidate.upsert({
    where: { entityType_primaryId_duplicateId: { entityType, primaryId, duplicateId } },
    create: { entityType, primaryId, duplicateId, score, reason },
    update: {},
  });
}

/** Checks a newly created venue against venues of other sources (and user submissions) within 150 m. */
export async function checkVenueDuplicates(v: { id: string; name: string; lat: number; lng: number; sourceKey: string }) {
  const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${v.lng}, ${v.lat}), 4326)::geography`;
  const rows = await db.$queryRaw<{ id: string; sim: number; dist: number }[]>`
    SELECT "id", similarity(lower("name"), lower(${v.name}))::float AS sim, ST_Distance("geog", ${point})::float AS dist
    FROM "Venue"
    WHERE "id" <> ${v.id} AND "status" <> 'HIDDEN' AND "sourceKey" IS DISTINCT FROM ${v.sourceKey}
      AND "geog" IS NOT NULL AND ST_DWithin("geog", ${point}, ${VENUE_MAX_DISTANCE_M})
      AND similarity(lower("name"), lower(${v.name})) >= ${VENUE_MIN_NAME_SIM}
    ORDER BY sim DESC LIMIT 5`;
  let n = 0;
  for (const r of rows) {
    const score = venueDuplicateScore(r.sim, r.dist);
    if (score >= CANDIDATE_THRESHOLD) {
      await record("VENUE", r.id, v.id, score, `name similarity ${r.sim.toFixed(2)}, ${Math.round(r.dist)} m apart`);
      n++;
    }
  }
  return n;
}

export async function checkEventDuplicates(e: { id: string; title: string; startsAt: Date; cityId: string; venueId: string | null; sourceKey: string }) {
  const from = new Date(e.startsAt.getTime() - EVENT_WINDOW_MIN * 60_000);
  const to = new Date(e.startsAt.getTime() + EVENT_WINDOW_MIN * 60_000);
  const rows = await db.$queryRaw<{ id: string; sim: number; startsAt: Date; venueId: string | null }[]>`
    SELECT "id", similarity(lower("title"), lower(${e.title}))::float AS sim, "startsAt", "venueId"
    FROM "Event"
    WHERE "id" <> ${e.id} AND "status" NOT IN ('REJECTED', 'CANCELED') AND "sourceKey" IS DISTINCT FROM ${e.sourceKey}
      AND "startsAt" BETWEEN ${from} AND ${to}
      AND ("cityId" = ${e.cityId} ${e.venueId ? Prisma.sql`OR "venueId" = ${e.venueId}` : Prisma.empty})
      AND similarity(lower("title"), lower(${e.title})) >= ${EVENT_MIN_TITLE_SIM}
    ORDER BY sim DESC LIMIT 5`;
  let n = 0;
  for (const r of rows) {
    const mins = (r.startsAt.getTime() - e.startsAt.getTime()) / 60_000;
    const score = eventDuplicateScore(r.sim, mins, !!e.venueId && r.venueId === e.venueId);
    if (score >= CANDIDATE_THRESHOLD) {
      await record("EVENT", r.id, e.id, score, `title similarity ${r.sim.toFixed(2)}, ${Math.round(Math.abs(mins))} min apart`);
      n++;
    }
  }
  return n;
}
