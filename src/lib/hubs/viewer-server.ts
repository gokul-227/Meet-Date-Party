// Shared server helpers for /cities and /communities App Router pages.
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { viewer } from "@/lib/security";
import { viewerHomeCity } from "@/lib/home-city";
import type { SocialUser } from "@/components/social-shell";
import type { CityChoice } from "@/components/discovery/shell-widgets";

export async function loadShellUser(): Promise<SocialUser | null> {
  const user = await viewer();
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    avatarId: user.avatarId,
  };
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

const citySelect = { slug: true, name: true, countryCode: true, lat: true, lng: true, timezone: true } as const;

/**
 * Resolves the visitor's city only when actually known (explicit ?city=, saved mdp_city cookie, the member's home city, or proxy geo headers).
 * Unlike city-suggest.ts, returns null instead of inventing a default city so empty states stay honest.
 */
export async function resolveKnownVisitorCity(queryCity?: string | null): Promise<CityChoice | null> {
  const jar = await cookies();
  const explicit = queryCity?.trim() || jar.get("mdp_city")?.value?.trim() || "";
  if (explicit && /^[a-z0-9-]{1,80}$/.test(explicit)) {
    const found = await db.city.findUnique({ where: { slug: explicit }, select: citySelect }).catch(() => null);
    if (found) return found;
  }

  const home = await viewerHomeCity().catch(() => null);
  if (home) return home;

  const h = await headers();
  const rawLat = h.get("cf-iplatitude");
  const rawLng = h.get("cf-iplongitude");
  const ipCity = h.get("cf-ipcity")?.trim();
  const ipCountry = h.get("cf-ipcountry")?.trim().toUpperCase();

  if (rawLat && rawLng) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const candidates = await db.city
        .findMany({ where: { featured: true }, select: citySelect, take: 200 })
        .catch(() => []);
      const near = candidates
        .map((c) => ({ c, d: km({ lat, lng }, c) }))
        .filter((x) => x.d < 120)
        .sort((a, b) => a.d - b.d)[0];
      if (near) return near.c;
    }
  }

  if (ipCity) {
    const where = ipCountry && /^[A-Z]{2}$/.test(ipCountry) ? { countryCode: ipCountry } : {};
    const candidates = await db.city
      .findMany({ where: { ...where, name: { equals: ipCity, mode: "insensitive" } }, select: citySelect, orderBy: { population: "desc" }, take: 5 })
      .catch(() => []);
    const match = candidates.find((c) => fold(c.name) === fold(ipCity));
    if (match) return match;
  }

  return null;
}
