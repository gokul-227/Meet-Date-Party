// Ticketmaster Discovery API v2 events by city centre (latlong+radius) or countryCode. Needs an API key, so the
// source stays disabled until an admin stores one. Budget: 2 req/s and 5,000 calls/day (in-process counter;
// the worker is the only scheduled caller). Every event keeps its Ticketmaster purchase URL and attribution.
import { z } from "zod";
import type { EventCategory } from "@/lib/discovery/taxonomy";
import { zonedToUtc, validZone } from "./ical-parser";
import { fetchJson } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import { SourceDisabledError, type Connector, type NormalizedEvent } from "../types";

const API = "https://app.ticketmaster.com/discovery/v2/events.json";
export const TM_DAILY_LIMIT = 5000;
const budget = { day: "", used: 0 };
function spend() {
  const day = new Date().toISOString().slice(0, 10);
  if (budget.day !== day) Object.assign(budget, { day, used: 0 });
  if (budget.used >= TM_DAILY_LIMIT) throw new SourceDisabledError("Ticketmaster daily quota (5,000 calls) reached in this process.");
  budget.used++;
}

type Named = { name?: string };
export type TmClassification = { primary?: boolean; segment?: Named; genre?: Named; subGenre?: Named };
export type TmEvent = {
  id: string;
  name?: string;
  url?: string;
  info?: string;
  pleaseNote?: string;
  description?: string;
  dates?: { start?: { localDate?: string; localTime?: string; dateTime?: string }; end?: { dateTime?: string }; timezone?: string; status?: { code?: string } };
  classifications?: TmClassification[];
  priceRanges?: { min?: number; max?: number; currency?: string }[];
  images?: { url?: string; width?: number; ratio?: string }[];
  _embedded?: { venues?: { id?: string; name?: string; address?: { line1?: string }; city?: { name?: string }; postalCode?: string; location?: { latitude?: string; longitude?: string }; timezone?: string }[] };
};

const GENRE_MAP: Record<string, string> = {
  "hip-hop/rap": "hip-hop", "r&b": "r-and-b", pop: "pop", rock: "rock", alternative: "indie", indie: "indie", metal: "metal",
  jazz: "jazz", classical: "classical", latin: "latin", soul: "soul", funk: "funk", house: "house", techno: "techno",
  trance: "trance", "drum & bass": "drum-and-bass", dubstep: "dubstep", disco: "disco", reggaeton: "reggaeton",
  afrobeats: "afrobeats", "afro-beat": "afrobeats", ambient: "ambient", experimental: "experimental", minimal: "minimal",
};
const ELECTRONIC = new Set(["house", "techno", "trance", "drum-and-bass", "dubstep", "minimal", "tech-house"]);

/** Maps Ticketmaster classifications onto EVENT_CATEGORIES + MUSIC_GENRES. */
export function mapTmClassification(cls: TmClassification[] | undefined, title: string): { category: EventCategory; genres: string[]; tags: string[] } {
  const c = cls?.find((x) => x.primary) ?? cls?.[0];
  const seg = c?.segment?.name?.toLowerCase() ?? "";
  const genre = c?.genre?.name?.toLowerCase() ?? "";
  const sub = c?.subGenre?.name?.toLowerCase() ?? "";
  const genres = [...new Set([GENRE_MAP[genre], GENRE_MAP[sub]].filter((g): g is string => !!g))];
  const tags = [c?.segment?.name, c?.genre?.name, c?.subGenre?.name].filter((t): t is string => !!t && t !== "Undefined").map((t) => cleanText(t, 60));
  const festival = /\bfest(ival)?\b/i.test(title);
  let category: EventCategory = "other";
  if (seg === "music") {
    if (festival) category = "festival";
    else if (genre === "dance/electronic" || genres.some((g) => ELECTRONIC.has(g))) category = "techno";
    else category = "concert";
  } else if (seg === "sports") category = "sports";
  else if (seg === "arts & theatre" || seg === "film") category = "art";
  else if (seg === "miscellaneous") {
    if (genre.includes("food") || genre.includes("drink")) category = "food-drink";
    else if (genre.includes("fair") || genre.includes("festival") || festival) category = "cultural-festival";
    else if (genre.includes("lecture") || genre.includes("seminar") || genre.includes("workshop")) category = "workshop";
    else if (genre.includes("community") || genre.includes("civic")) category = "community";
  }
  return { category, genres, tags };
}

export function normalizeTmEvent(ev: TmEvent, citySlug?: string): NormalizedEvent | null {
  const title = cleanText(ev.name, 300);
  if (!ev.id || !title) return null;
  if (ev.dates?.status?.code === "cancelled") return null;
  const tz = ev.dates?.timezone && validZone(ev.dates.timezone) ? ev.dates.timezone : ev._embedded?.venues?.[0]?.timezone;
  let startsAt: Date | null = null;
  if (ev.dates?.start?.dateTime) startsAt = new Date(ev.dates.start.dateTime);
  else if (ev.dates?.start?.localDate) {
    const [y, m, d] = ev.dates.start.localDate.split("-").map(Number);
    const [h, mi, s] = (ev.dates.start.localTime ?? "00:00:00").split(":").map(Number);
    startsAt = zonedToUtc(y, m, d, h || 0, mi || 0, s || 0, tz && validZone(tz) ? tz : "UTC");
  }
  if (!startsAt || Number.isNaN(startsAt.getTime())) return null;
  const end = ev.dates?.end?.dateTime ? new Date(ev.dates.end.dateTime) : null;
  const venue = ev._embedded?.venues?.[0];
  const lat = Number(venue?.location?.latitude), lng = Number(venue?.location?.longitude);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) && venue?.location?.latitude !== undefined;
  const prices = (ev.priceRanges ?? []).filter((p) => typeof p.min === "number" || typeof p.max === "number");
  const mins = prices.map((p) => p.min ?? p.max!).filter(Number.isFinite), maxs = prices.map((p) => p.max ?? p.min!).filter(Number.isFinite);
  const image = [...(ev.images ?? [])].filter((i) => i.url).sort((a, b) => (b.ratio === "16_9" ? 1 : 0) - (a.ratio === "16_9" ? 1 : 0) || (b.width ?? 0) - (a.width ?? 0))[0];
  const cls = mapTmClassification(ev.classifications, title);
  const url = httpOrEmpty(ev.url);
  return {
    kind: "EVENT",
    externalId: ev.id,
    title,
    description: cleanRichText([ev.description, ev.info, ev.pleaseNote].filter(Boolean).join("\n"), 8000),
    category: cls.category,
    genres: cls.genres,
    tags: cls.tags,
    startsAt,
    endsAt: end && !Number.isNaN(end.getTime()) ? end : null,
    timezone: tz && validZone(tz) ? tz : undefined,
    venueName: cleanText(venue?.name, 300),
    ...(venue?.id ? { venueExternalId: cleanText(venue.id, 200) } : {}),
    address: cleanText([venue?.address?.line1, [venue?.postalCode, venue?.city?.name].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: hasGeo ? lat : null,
    lng: hasGeo ? lng : null,
    priceMinCents: mins.length ? Math.round(Math.min(...mins) * 100) : null,
    priceMaxCents: maxs.length ? Math.round(Math.max(...maxs) * 100) : null,
    currency: prices[0]?.currency?.toUpperCase().slice(0, 3),
    isFree: false,
    ticketUrl: url,
    externalUrl: url,
    imageUrl: httpOrEmpty(image?.url),
    recurrence: "",
    isAdult: false,
    citySlug,
  };
}

const configSchema = z
  .object({
    citySlug: z.string().max(120).optional(),
    countryCode: z.string().length(2).optional(),
    radiusKm: z.number().int().min(1).max(100).default(30),
    maxPages: z.number().int().min(1).max(5).default(3),
    classificationName: z.string().max(60).optional(),
  })
  .refine((c) => c.citySlug || c.countryCode, "Set citySlug or countryCode.");

export const ticketmaster: Connector = {
  id: "ticketmaster",
  name: "Ticketmaster Discovery API",
  entity: "EVENT",
  description: "Concerts, sports, arts and festivals with Ticketmaster purchase links (API key required).",
  defaultConfig: { citySlug: "london-gb", radiusKm: 30, maxPages: 3 },
  configSchema,
  license: "Ticketmaster API Terms of Use",
  licenseUrl: "https://developer.ticketmaster.com/support/terms-of-use/",
  attribution: "Event data provided by Ticketmaster",
  commercialUse: "UNVERIFIED",
  needsApiKey: true,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.apiKey) throw new SourceDisabledError("Ticketmaster API key is not configured.");
    for (let page = 0; page < cfg.maxPages; page++) {
      const p = new URLSearchParams({ apikey: ctx.apiKey, size: "200", page: String(page), sort: "date,asc", startDateTime: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") });
      if (ctx.city) {
        p.set("latlong", `${ctx.city.lat},${ctx.city.lng}`);
        p.set("radius", String(cfg.radiusKm));
        p.set("unit", "km");
      } else if (cfg.countryCode) p.set("countryCode", cfg.countryCode.toUpperCase());
      if (cfg.classificationName) p.set("classificationName", cfg.classificationName);
      spend();
      const data = await fetchJson<{ _embedded?: { events?: unknown[] }; page?: { totalPages?: number } }>(`${API}?${p}`, { minIntervalMs: 500, signal: ctx.signal, label: "Ticketmaster Discovery API" });
      const events = data._embedded?.events ?? [];
      if (events.length) yield events;
      if (!events.length || page + 1 >= (data.page?.totalPages ?? 0)) break;
    }
  },
  normalize(raw, ctx) {
    return normalizeTmEvent(raw as TmEvent, ctx.city?.slug);
  },
};
