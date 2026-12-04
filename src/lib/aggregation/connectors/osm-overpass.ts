// OpenStreetMap venues for ONE city per run via the public Overpass API. With tileKm > 0 the city radius is
// split into bbox tiles queried sequentially (5 s apart) to stay within Overpass limits. Upsert key: osm type/id.
// Large-scale production use should move to a self-hosted Geofabrik extract (docs/data-sources/CONNECTOR_GUIDE.md).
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

/**
 * Extra venue groups (opt-in via config.extraGroups) that map onto existing VenueCategory values plus a tag,
 * because the VenueCategory enum is fixed by the schema. Venues only: never people, never shops.
 * ADULT is 18+ (adultOnly) and covers amenity=stripclub / swingerclub only.
 */
export const OSM_EXTRA_GROUPS = {
  ADULT: ['["amenity"="stripclub"]', '["amenity"="swingerclub"]'],
  NIGHTLIFE: ['["amenity"="nightclub"]', '["leisure"="dance"]', '["amenity"="music_venue"]', '["amenity"="concert_hall"]'],
  THEATRE: ['["amenity"="theatre"]', '["amenity"="arts_centre"]'],
  CINEMA: ['["amenity"="cinema"]'],
  CONFERENCE: ['["amenity"="conference_centre"]', '["amenity"="exhibition_centre"]', '["amenity"="events_venue"]'],
  COWORKING: ['["office"="coworking"]', '["amenity"="coworking_space"]', '["leisure"="hackerspace"]'],
  CAMPUS: ['["amenity"="university"]', '["amenity"="college"]'],
  FESTIVAL_GROUNDS: ['["leisure"="festival_grounds"]', '["landuse"="festival_grounds"]'],
  PARKS: ['["leisure"="park"]'],
  MUSEUMS: ['["tourism"="museum"]', '["tourism"="gallery"]', '["amenity"="arts_centre"]'],
} as const;
export type OsmExtraGroup = keyof typeof OSM_EXTRA_GROUPS;
export const OSM_EXTRA_GROUP_KEYS = Object.keys(OSM_EXTRA_GROUPS) as OsmExtraGroup[];

export type OsmTags = Record<string, string>;
/** Maps OSM tags onto our VenueCategory (null = not a venue we import). */
export function mapOsmTags(t: OsmTags): { category: VenueCategoryValue; adultOnly: boolean; extraTags?: string[] } | null {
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
  switch (a) {
    case "theatre":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["theatre"] };
    case "arts_centre":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["arts-centre"] };
    case "cinema":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["cinema"] };
    case "conference_centre":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["conference-centre"] };
    case "exhibition_centre":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["exhibition-centre"] };
    case "university":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["campus", "university"] };
    case "college":
      return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["campus", "college"] };
  }
  if (t.leisure === "hackerspace") return { category: "STARTUP_HUB", adultOnly: false, extraTags: ["hackerspace", "tech"] };
  if (t.leisure === "dance") return { category: "NIGHTCLUB", adultOnly: false, extraTags: ["dance-hall"] };
  if (t.leisure === "festival_grounds" || t.landuse === "festival_grounds") return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["festival-grounds"] };
  if (t.tourism === "museum") return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["museum"] };
  if (t.tourism === "gallery") return { category: "EVENT_SPACE", adultOnly: false, extraTags: ["gallery", "art"] };
  if (t.leisure === "park") return { category: "OTHER", adultOnly: false, extraTags: ["park", "outdoors"] };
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
  if (t.lgbtq === "primary" || t.lgbtq === "only" || t.gay === "yes") out.add("lgbtq");
  if (t.min_age && Number(t.min_age) >= 18) out.add("age:18+");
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
    tags: [...new Set([...(mapped.extraTags ?? []), ...osmVenueTags(t)])].slice(0, 30),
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
  radiusKm: z.number().min(0.5).max(30).default(5),
  /** Square tile edge for chunked queries (keeps each Overpass request small); 0 = one radius query. */
  tileKm: z.number().min(0).max(30).default(0),
  categories: z.array(z.enum(OSM_CATEGORIES as [VenueCategoryValue, ...VenueCategoryValue[]])).min(1).default(["BAR", "PUB", "NIGHTCLUB", "CAFE", "RESTAURANT"]),
  /** Opt-in extra venue groups (theatres, cinemas, campuses, festival grounds, hackerspaces, 18+ venues). */
  extraGroups: z.array(z.enum(OSM_EXTRA_GROUP_KEYS as [OsmExtraGroup, ...OsmExtraGroup[]])).default([]),
  timeoutSeconds: z.number().int().min(10).max(180).default(120),
  /** Public instance (allowlisted). Production uses a self-hosted extract instead, see CONNECTOR_GUIDE.md. */
  endpoint: z.enum([OVERPASS_URL, "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]).default(OVERPASS_URL),
});

function selectorsFor(categories: VenueCategoryValue[], extraGroups: OsmExtraGroup[]) {
  return [...new Set([...categories.flatMap((c) => OSM_SELECTORS[c] ?? []), ...extraGroups.flatMap((g) => OSM_EXTRA_GROUPS[g])])];
}

export function overpassQuery(lat: number, lng: number, radiusM: number, categories: VenueCategoryValue[], timeout: number, extraGroups: OsmExtraGroup[] = []) {
  const parts = selectorsFor(categories, extraGroups).map((sel) => `nwr${sel}["name"](around:${Math.round(radiusM)},${lat},${lng});`);
  return `[out:json][timeout:${timeout}];(${parts.join("")});out center tags;`;
}

export type Bbox = { s: number; w: number; n: number; e: number };
export function overpassBboxQuery(b: Bbox, categories: VenueCategoryValue[], timeout: number, extraGroups: OsmExtraGroup[] = []) {
  const bb = [b.s, b.w, b.n, b.e].map((x) => x.toFixed(5)).join(",");
  const parts = selectorsFor(categories, extraGroups).map((sel) => `nwr${sel}["name"](${bb});`);
  return `[out:json][timeout:${timeout}];(${parts.join("")});out center tags;`;
}

/** Square tiles (edge tileKm) covering the circle of radiusKm around a point; tiles fully outside the circle are dropped. */
export function radiusTiles(lat: number, lng: number, radiusKm: number, tileKm: number): Bbox[] {
  const dLat = 1 / 110.574, dLng = 1 / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  const n = Math.max(1, Math.ceil((2 * radiusKm) / tileKm));
  const edge = (2 * radiusKm) / n;
  const out: Bbox[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const y0 = -radiusKm + i * edge, y1 = y0 + edge, x0 = -radiusKm + j * edge, x1 = x0 + edge;
      const ny = Math.max(y0, Math.min(0, y1)), nx = Math.max(x0, Math.min(0, x1)); // nearest point to centre
      if (nx * nx + ny * ny > radiusKm * radiusKm) continue;
      out.push({ s: lat + y0 * dLat, n: lat + y1 * dLat, w: lng + x0 * dLng, e: lng + x1 * dLng });
    }
  return out;
}

export const osmOverpass: Connector = {
  id: "osm-overpass",
  name: "OpenStreetMap venues (Overpass, one city per run)",
  entity: "VENUE",
  description: "Bars, pubs, clubs, cafés, restaurants, music venues, hotels, coworking; opt-in theatres, cinemas, parks, museums, galleries, campuses, festival grounds, hackerspaces and 18+ venues.",
  defaultConfig: { citySlug: "berlin-de", radiusKm: 5, categories: ["BAR", "PUB", "NIGHTCLUB", "CAFE", "RESTAURANT"], timeoutSeconds: 120 },
  configSchema,
  license: "ODbL 1.0",
  licenseUrl: "https://www.openstreetmap.org/copyright",
  attribution: "© OpenStreetMap contributors (ODbL)",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.city) throw new Error(`City "${cfg.citySlug}" not found; import GeoNames cities first.`);
    const queries = cfg.tileKm > 0
      ? radiusTiles(ctx.city.lat, ctx.city.lng, cfg.radiusKm, cfg.tileKm).map((b) => overpassBboxQuery(b, cfg.categories, cfg.timeoutSeconds, cfg.extraGroups))
      : [overpassQuery(ctx.city.lat, ctx.city.lng, cfg.radiusKm * 1000, cfg.categories, cfg.timeoutSeconds, cfg.extraGroups)];
    const seen = new Set<string>(); // ways/relations crossing tile edges come back once per tile
    for (const query of queries) {
      const data = await fetchJson<{ elements?: unknown }>(cfg.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(query),
        timeoutMs: (cfg.timeoutSeconds + 30) * 1000,
        retries: 3,
        minIntervalMs: 5000, // public instance etiquette: sequential requests with a pause
        signal: ctx.signal,
        label: "Overpass API",
      });
      const els = requireArray(data.elements, "elements").filter((e) => {
        const k = `${(e as OsmEl).type}/${(e as OsmEl).id}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      for (let i = 0; i < els.length; i += 500) yield els.slice(i, i + 500);
    }
  },
  normalize(raw, ctx) {
    return normalizeOsmElement(raw as OsmEl, ctx.city?.slug ?? (ctx.config.citySlug as string));
  },
};
