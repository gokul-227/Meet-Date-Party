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
    ORDER BY distance_m ASC
    LIMIT ${limit}`;
  return rows;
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
