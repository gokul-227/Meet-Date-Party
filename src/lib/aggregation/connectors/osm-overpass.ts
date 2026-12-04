// OpenStreetMap venues for ONE city per run via the public Overpass API (dev only, one request per run).
// Production must use a self-hosted Geofabrik extract + osm2pgsql (see docs/data-sources/CONNECTOR_GUIDE.md).
import { z } from "zod";
import { fetchJson, requireArray } from "../http";
import { cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedVenue, VenueCategoryValue } from "../types";

export const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

/** Category → Overpass tag selectors. */
export const OSM_SELECTORS: Partial<Record<VenueCategoryValue, string[]>> = {
  RESTAURANT: ['["amenity"="restaurant"]'],
  BAR: ['["amenity"="bar"]'],
  PUB: ['["amenity"="pub"]'],
  NIGHTCLUB: ['["amenity"="nightclub"]'],
  CAFE: ['["amenity"="cafe"]'],
  STRIP_CLUB: ['["amenity"="stripclub"]'],
  ADULT_VENUE: ['["amenity"="swingerclub"]'],
  EVENT_SPACE: ['["amenity"="events_venue"]'],
  MUSIC_VENUE: ['["amenity"="music_venue"]'],
  CONCERT_HALL: ['["amenity"="concert_hall"]'],
  HOTEL: ['["tourism"="hotel"]'],
  COWORKING: ['["office"="coworking"]', '["amenity"="coworking_space"]'],
  BEACH_CLUB: ['["leisure"="beach_resort"]'],
};
export const OSM_CATEGORIES = Object.keys(OSM_SELECTORS) as VenueCategoryValue[];

export type OsmTags = Record<string, string>;
/** Maps OSM tags onto our VenueCategory (null = not a venue we import). */
export function mapOsmTags(t: OsmTags): { category: VenueCategoryValue; adultOnly: boolean } | null {
  const a = t.amenity;
  const yes = (k: string) => t[k] === "yes";
  if (t.leisure === "beach_resort") return a === "bar" || yes("bar") || a === "nightclub" ? { category: "BEACH_CLUB", adultOnly: false } : null;
  switch (a) {
    case "stripclub":
      return { category: "STRIP_CLUB", adultOnly: true };
    case "swingerclub":
      return { category: "ADULT_VENUE", adultOnly: true };
    case "nightclub":
      return { category: "NIGHTCLUB", adultOnly: false };
    case "bar":
      if (yes("rooftop") || t["roof_terrace"] === "yes" || t["bar:rooftop"] === "yes") return { category: "ROOFTOP_BAR", adultOnly: false };
      if (t.bar === "lounge" || yes("lounge")) return { category: "LOUNGE", adultOnly: false };
      return { category: "BAR", adultOnly: false };
    case "pub":
      return { category: "PUB", adultOnly: false };
    case "restaurant":
      return { category: "RESTAURANT", adultOnly: false };
    case "cafe":
      return { category: "CAFE", adultOnly: false };
    case "events_venue":
      return { category: "EVENT_SPACE", adultOnly: false };
    case "music_venue":
      return { category: "MUSIC_VENUE", adultOnly: false };
    case "concert_hall":
      return { category: "CONCERT_HALL", adultOnly: false };
    case "coworking_space":
      return { category: "COWORKING", adultOnly: false };
  }
  if (t.office === "coworking") return { category: "COWORKING", adultOnly: false };
  if (t.tourism === "hotel") return { category: "HOTEL", adultOnly: false };
  return null;
}

export function osmAddress(t: OsmTags) {
  const street = [t["addr:street"] ?? t["addr:place"], t["addr:housenumber"]].filter(Boolean).join(" ");
  const city = [t["addr:postcode"], t["addr:city"]].filter(Boolean).join(" ");
  return cleanText([street, city].filter(Boolean).join(", "), 400);
}

export function osmVenueTags(t: OsmTags): string[] {
  const out = new Set<string>();
  for (const c of (t.cuisine ?? "").split(";")) if (c.trim()) out.add(`cuisine:${c.trim().toLowerCase()}`);
  for (const k of Object.keys(t)) if (k.startsWith("music:") && t[k] === "yes") out.add(k.toLowerCase());
  if (t.outdoor_seating === "yes") out.add("outdoor-seating");
  if (t.wheelchair === "yes") out.add("wheelchair-accessible");
  if (t.internet_access === "wlan" || t.internet_access === "yes") out.add("wifi");
  if (t.stars) out.add(`stars:${t.stars}`);
  return [...out].map((s) => s.slice(0, 60)).slice(0, 30);
}

type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: OsmTags };

export function normalizeOsmElement(el: OsmEl, citySlug?: string): NormalizedVenue | null {
  const t = el.tags ?? {};
  const name = cleanText(t.name ?? t["name:en"], 200);
  if (!name) return null;
  const mapped = mapOsmTags(t);
  if (!mapped) return null;
  const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
  if (lat === undefined || lng === undefined) return null;
  return {
    kind: "VENUE",
    externalId: `${el.type}/${el.id}`,
    name,
    category: mapped.category,
    adultOnly: mapped.adultOnly,
    tags: osmVenueTags(t),
    description: cleanText(t.description, 4000),
    address: osmAddress(t),
    lat,
    lng,
    website: httpOrEmpty(t.website ?? t["contact:website"]),
    phone: cleanText(t.phone ?? t["contact:phone"], 80),
    openingHours: cleanText(t.opening_hours, 1000),
    citySlug,
    externalUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
  };
}

const configSchema = z.object({
  citySlug: z.string().min(1).max(120),
  radiusKm: z.number().min(0.5).max(15).default(5),
  categories: z.array(z.enum(OSM_CATEGORIES as [VenueCategoryValue, ...VenueCategoryValue[]])).min(1).default(["BAR", "PUB", "NIGHTCLUB", "CAFE", "RESTAURANT"]),
  timeoutSeconds: z.number().int().min(10).max(180).default(120),
  /** Public instance (allowlisted). Production uses a self-hosted extract instead, see CONNECTOR_GUIDE.md. */
  endpoint: z.enum([OVERPASS_URL, "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]).default(OVERPASS_URL),
});

export function overpassQuery(lat: number, lng: number, radiusM: number, categories: VenueCategoryValue[], timeout: number) {
  const parts = categories.flatMap((c) => (OSM_SELECTORS[c] ?? []).map((sel) => `nwr${sel}["name"](around:${Math.round(radiusM)},${lat},${lng});`));
  return `[out:json][timeout:${timeout}];(${parts.join("")});out center tags;`;
}

export const osmOverpass: Connector = {
  id: "osm-overpass",
  name: "OpenStreetMap venues (Overpass, one city per run)",
  entity: "VENUE",
  description: "Bars, pubs, clubs, cafés, restaurants, music venues, hotels and coworking spaces around a city centre.",
  defaultConfig: { citySlug: "berlin-de", radiusKm: 5, categories: ["BAR", "PUB", "NIGHTCLUB", "CAFE", "RESTAURANT"], timeoutSeconds: 120 },
  configSchema,
  license: "ODbL 1.0",
  licenseUrl: "https://www.openstreetmap.org/copyright",
  attribution: "© OpenStreetMap contributors, ODbL",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.city) throw new Error(`City "${cfg.citySlug}" not found; import GeoNames cities first.`);
    const query = overpassQuery(ctx.city.lat, ctx.city.lng, cfg.radiusKm * 1000, cfg.categories, cfg.timeoutSeconds);
    const data = await fetchJson<{ elements?: unknown }>(cfg.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "data=" + encodeURIComponent(query),
      timeoutMs: (cfg.timeoutSeconds + 30) * 1000,
      retries: 1,
      signal: ctx.signal,
      label: "Overpass API",
    });
    const els = requireArray(data.elements, "elements");
    for (let i = 0; i < els.length; i += 500) yield els.slice(i, i + 500);
  },
  normalize(raw, ctx) {
    return normalizeOsmElement(raw as OsmEl, ctx.city?.slug ?? (ctx.config.citySlug as string));
  },
};
