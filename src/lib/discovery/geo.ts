// PostGIS helpers. Exact user locations are never stored or returned; only venues/events/cities have coordinates.
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export type Near = { lat: number; lng: number; radiusKm: number };

/** IDs of rows in `table` within radius, nearest first. table is a fixed identifier, never user input. */
export async function idsNear(table: "Venue" | "Event" | "City", near: Near, limit = 200, where?: Prisma.Sql) {
  const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${near.lng}, ${near.lat}), 4326)::geography`;
  const rows = await db.$queryRaw<{ id: string; distance_m: number }[]>`
    SELECT "id", ST_Distance("geog", ${point}) AS distance_m
    FROM ${Prisma.raw(`"${table}"`)}
    WHERE "geog" IS NOT NULL AND ST_DWithin("geog", ${point}, ${near.radiusKm * 1000})
    ${where ? Prisma.sql`AND ${where}` : Prisma.empty}
    ORDER BY distance_m ASC, "id" ASC
    LIMIT ${limit}`;
  return rows;
}

export type Box = { minLat: number; minLng: number; maxLat: number; maxLng: number };
/** A map viewport, clamped to valid coordinates; null when incomplete or inverted. Wider than 3 degrees is refused. */
export function validBox(minLat?: number, minLng?: number, maxLat?: number, maxLng?: number): Box | null {
  if ([minLat, minLng, maxLat, maxLng].some((x) => x === undefined || !Number.isFinite(x))) return null;
  const b = { minLat: Math.max(-90, minLat!), maxLat: Math.min(90, maxLat!), minLng: Math.max(-180, minLng!), maxLng: Math.min(180, maxLng!) };
  if (b.minLat >= b.maxLat || b.minLng >= b.maxLng) return null;
  if (b.maxLat - b.minLat > 3 || b.maxLng - b.minLng > 3) return null;
  return b;
}

/** IDs of rows whose PostGIS point lies in the box (uses the GiST index on "geog"). table is a fixed identifier. */
export async function idsInBox(table: "Venue" | "Event", box: Box, limit = 2000) {
  const env = Prisma.sql`ST_MakeEnvelope(${box.minLng}, ${box.minLat}, ${box.maxLng}, ${box.maxLat}, 4326)`;
  // "&&" on geography uses the GiST index but compares padded boxes; the planar check makes the edge exact.
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM ${Prisma.raw(`"${table}"`)}
    WHERE "geog" IS NOT NULL AND "geog" && ${env}::geography AND ST_Covers(${env}, "geog"::geometry)
    LIMIT ${limit}`;
  return rows.map((r) => r.id);
}

export function validNear(lat?: number, lng?: number, radiusKm?: number): Near | undefined {
  if (lat === undefined || lng === undefined) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng, radiusKm: Math.min(200, Math.max(0.2, radiusKm ?? 10)) };
}

/** Haversine distance in km (used in tests and for in-memory ranking). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371,
    toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat),
    dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
