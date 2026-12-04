// "Que faire à Paris ?" (Ville de Paris open data, ODbL) via the Opendatasoft Explore API v2.1.
// Dataset id and fields verified live on 2026-12-04: que-faire-a-paris- (id, title, lead_text, description,
// date_start, date_end, lat_lon, address_*, url, cover_url, price_type, access_link, qfap_tags, updated_at).
import { z } from "zod";
import type { EventCategory } from "@/lib/discovery/taxonomy";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";

const API = "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records";
const FIELDS = "id,title,lead_text,description,date_start,date_end,lat_lon,address_name,address_street,address_zipcode,address_city,url,cover_url,price_type,access_link,qfap_tags,updated_at";

export function mapQfapTags(tags: string): EventCategory {
  const t = tags.toLowerCase();
  if (/concert/.test(t)) return "concert";
  if (/clubbing|soir[ée]e/.test(t)) return "nightlife";
  if (/festival/.test(t)) return "cultural-festival";
  if (/expo|art contemporain|peinture|photo/.test(t)) return "art";
  if (/atelier|stage|cours/.test(t)) return "workshop";
  if (/sport/.test(t)) return "sports";
  if (/gourmand|food|gastronom/.test(t)) return "food-drink";
  if (/conf[ée]rence|d[ée]bat|rencontre/.test(t)) return "community";
  if (/th[ée][âa]tre|spectacle|danse|cin[ée]ma|humour|cirque/.test(t)) return "art";
  return "other";
}

type QfapRecord = {
  id?: string; title?: string; lead_text?: string; description?: string; date_start?: string; date_end?: string;
  lat_lon?: { lat?: number; lon?: number } | null; address_name?: string; address_street?: string; address_zipcode?: string; address_city?: string;
  url?: string; cover_url?: string; price_type?: string; access_link?: string; qfap_tags?: string;
};

export function normalizeQfap(r: QfapRecord, citySlug: string): NormalizedEvent | null {
  const title = cleanText(r.title, 300);
  const start = r.date_start ? new Date(r.date_start) : null;
  if (!r.id || !title || !start || Number.isNaN(start.getTime())) return null;
  const end = r.date_end ? new Date(r.date_end) : null;
  const lat = r.lat_lon?.lat, lng = r.lat_lon?.lon;
  const tags = (r.qfap_tags ?? "").split(";").map((s) => cleanText(s, 60)).filter(Boolean);
  return {
    kind: "EVENT",
    externalId: String(r.id),
    title,
    description: cleanRichText([r.lead_text, r.description].filter(Boolean).join("\n"), 8000),
    category: mapQfapTags(r.qfap_tags ?? ""),
    genres: [],
    tags,
    startsAt: start,
    endsAt: end && !Number.isNaN(end.getTime()) && end > start ? end : null,
    timezone: "Europe/Paris",
    venueName: cleanText(r.address_name, 300),
    address: cleanText([r.address_street, [r.address_zipcode, r.address_city].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: typeof lat === "number" ? lat : null,
    lng: typeof lng === "number" ? lng : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: r.price_type === "gratuit",
    ticketUrl: httpOrEmpty(r.access_link),
    externalUrl: httpOrEmpty(r.url),
    imageUrl: httpOrEmpty(r.cover_url),
    recurrence: "",
    isAdult: false,
    citySlug,
  };
}

const configSchema = z.object({ citySlug: z.string().min(1).max(120).default("paris-fr"), maxRecords: z.number().int().min(100).max(9900).default(2000) });

export const parisQueFaire: Connector = {
  id: "paris-quefaire",
  name: "Que faire à Paris (Paris open data)",
  entity: "EVENT",
  description: "Upcoming events and activities published by the Ville de Paris.",
  defaultConfig: { citySlug: "paris-fr", maxRecords: 2000 },
  configSchema,
  license: "ODbL 1.0",
  licenseUrl: "https://opendata.paris.fr/explore/dataset/que-faire-a-paris-/information/",
  attribution: "Ville de Paris – Que faire à Paris (opendata.paris.fr), ODbL",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    for (let offset = 0; offset < cfg.maxRecords; offset += 100) {
      const p = new URLSearchParams({ select: FIELDS, where: "date_end >= now()", order_by: "date_start asc", limit: "100", offset: String(offset) });
      const data = await fetchJson<{ results?: unknown }>(`${API}?${p}`, { minIntervalMs: 500, signal: ctx.signal, label: "Paris open data" });
      const rows = requireArray(data.results, "results");
      if (rows.length) yield rows;
      if (rows.length < 100) break;
    }
  },
  normalize(raw, ctx) {
    return normalizeQfap(raw as QfapRecord, ctx.city?.slug ?? String(ctx.config.citySlug));
  },
};
