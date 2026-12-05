// SeatGeek Platform API (https://platform.seatgeek.com). Needs a free client_id (stored encrypted on the source;
// seeded disabled). Terms: https://seatgeek.com/api-terms — commercial use/caching not yet reviewed, so
// Performer images: the API terms let apps display API content (incl. performer images) when the event links back
// to SeatGeek, which every event does via ticketUrl. Images are hotlinked from SeatGeek's CDN, never copied
// (includeImages, default on since 2026-12-05). Keeps the SeatGeek purchase URL.
import { z } from "zod";
import { classifyEvent } from "../classify";
import { fetchJson, requireArray } from "../http";
import { cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import type { EventCategory } from "@/lib/discovery/taxonomy";

export const SEATGEEK_API = "https://api.seatgeek.com/2/events";
export type SgEvent = {
  id?: number; title?: string; short_title?: string; datetime_utc?: string | null; enddatetime_utc?: string | null; datetime_tbd?: boolean;
  time_tbd?: boolean; type?: string; url?: string; status?: string;
  venue?: { name?: string; address?: string; extended_address?: string; timezone?: string; location?: { lat?: number; lon?: number } } | null;
  taxonomies?: { name?: string }[] | null; performers?: { name?: string; image?: string | null; genres?: { slug?: string }[] }[] | null;
  stats?: { lowest_price?: number | null; highest_price?: number | null } | null;
};

const TYPE_FALLBACK: Record<string, EventCategory> = { concert: "concert", music_festival: "festival", comedy: "theatre", theater: "theatre", broadway_tickets_national: "theatre", classical: "concert" };

export function normalizeSgEvent(e: SgEvent, citySlug?: string, includeImages = true): NormalizedEvent | null {
  const title = cleanText(e.title ?? e.short_title, 300);
  if (!e.id || !title || !e.datetime_utc || e.datetime_tbd) return null;
  if (e.status && /cancel|postpon/i.test(e.status)) return null;
  const start = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(e.datetime_utc) ? e.datetime_utc : `${e.datetime_utc}Z`);
  if (Number.isNaN(start.getTime())) return null;
  const end = e.enddatetime_utc ? new Date(`${e.enddatetime_utc}Z`) : null;
  const v = e.venue ?? {};
  const categories = [e.type ?? "", ...(e.taxonomies ?? []).map((t) => t.name ?? "")].map((s) => s.replace(/_/g, " ")).filter(Boolean);
  const genres = [...new Set((e.performers ?? []).flatMap((p) => (p.genres ?? []).map((g) => cleanText(g.slug, 40))).filter(Boolean))].slice(0, 20);
  const cls = classifyEvent({ title, categories: [...categories, ...genres] }, TYPE_FALLBACK[e.type ?? ""] ?? (/sports|nba|nfl|mlb|nhl|mls|ncaa/.test(e.type ?? "") ? "sports" : "other"));
  const cents = (x: number | null | undefined) => (typeof x === "number" && x >= 0 ? Math.round(x * 100) : null);
  const lat = v.location?.lat, lng = v.location?.lon;
  return {
    kind: "EVENT",
    externalId: String(e.id),
    title,
    description: "",
    category: cls.category,
    genres,
    tags: cls.tags,
    startsAt: start,
    endsAt: end && !Number.isNaN(end.getTime()) && end > start ? end : null,
    timezone: v.timezone ?? undefined,
    venueName: cleanText(v.name, 300),
    address: cleanText([v.address, v.extended_address].filter(Boolean).join(", "), 400),
    lat: typeof lat === "number" ? lat : null,
    lng: typeof lng === "number" ? lng : null,
    priceMinCents: cents(e.stats?.lowest_price),
    priceMaxCents: cents(e.stats?.highest_price),
    currency: "USD",
    isFree: false,
    ticketUrl: httpOrEmpty(e.url),
    externalUrl: httpOrEmpty(e.url),
    imageUrl: includeImages ? httpOrEmpty((e.performers ?? []).find((p) => p.image)?.image ?? "") : "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug,
  };
}

const configSchema = z.object({
  citySlug: z.string().min(1).max(120).default("new-york-city-us"),
  rangeMiles: z.number().int().min(1).max(100).default(25),
  maxPages: z.number().int().min(1).max(20).default(5),
  includeImages: z.boolean().default(true),
});

export const seatgeek: Connector = {
  id: "seatgeek",
  name: "SeatGeek Platform (needs client_id)",
  entity: "EVENT",
  description: "Concerts, sports, comedy and theatre around a city (US/CA strongest). Free client_id required.",
  defaultConfig: { citySlug: "new-york-city-us", rangeMiles: 25, maxPages: 5, includeImages: true },
  configSchema,
  license: "SeatGeek API Terms",
  licenseUrl: "https://seatgeek.com/api-terms",
  attribution: "Event data provided by SeatGeek",
  commercialUse: "UNVERIFIED",
  needsApiKey: true,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.apiKey) throw new Error("SeatGeek client_id missing.");
    if (!ctx.city) throw new Error(`City "${cfg.citySlug}" not found.`);
    for (let page = 1; page <= cfg.maxPages; page++) {
      const p = new URLSearchParams({
        client_id: ctx.apiKey, lat: String(ctx.city.lat), lon: String(ctx.city.lng), range: `${cfg.rangeMiles}mi`,
        "datetime_utc.gte": new Date().toISOString().slice(0, 19), per_page: "100", page: String(page), sort: "datetime_utc.asc",
      });
      const data = await fetchJson<{ events?: unknown; meta?: { total?: number } }>(`${SEATGEEK_API}?${p}`, { minIntervalMs: 1000, signal: ctx.signal, label: "SeatGeek API" });
      const rows = requireArray(data.events, "events");
      if (rows.length) yield rows;
      if (rows.length < 100) break;
    }
  },
  normalize(raw, ctx) {
    return normalizeSgEvent(raw as SgEvent, ctx.city?.slug ?? String(ctx.config.citySlug), ctx.config.includeImages !== false);
  },
};
