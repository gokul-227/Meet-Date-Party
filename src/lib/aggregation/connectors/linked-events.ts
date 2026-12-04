// Linked Events (City of Helsinki event API; other Finnish cities run the same software). Data CC BY 4.0.
// Images whose licence is "event_only" may only be used to promote that event, so their URLs are NOT stored;
// only cc_by images are kept. Fields verified live 2026-12-04 against https://api.hel.fi/linkedevents/v1/event/.
import { z } from "zod";
import { classifyEvent } from "../classify";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import { parseLocalDateTime } from "./opendatasoft";

type Lang = Record<string, string | null | undefined> | null | undefined;
type LeImage = { license?: string | null; url?: string | null };
type LeKeyword = { id?: string; name?: Lang };
type LePlace = {
  id?: string; name?: Lang; street_address?: Lang; address_locality?: Lang; postal_code?: string | null;
  position?: { type?: string; coordinates?: [number, number] } | null;
};
export type LeEvent = {
  id?: string; name?: Lang; short_description?: Lang; description?: Lang; start_time?: string | null; end_time?: string | null;
  event_status?: string | null; deleted?: boolean; super_event_type?: string | null; info_url?: Lang; location?: LePlace | null;
  location_extra_info?: Lang; keywords?: LeKeyword[]; images?: LeImage[];
  offers?: { is_free?: boolean; info_url?: Lang; price?: Lang }[]; audience_min_age?: number | null; "@id"?: string;
};

const LANGS = ["en", "fi", "sv"] as const;
export function pickLang(v: Lang, max = 8000): string {
  if (!v) return "";
  for (const l of LANGS) if (v[l]) return String(v[l]).slice(0, max);
  const first = Object.values(v).find(Boolean);
  return first ? String(first).slice(0, max) : "";
}

/** First image whose licence permits reuse (cc_by). event_only and unknown licences are never stored. */
export function reusableImage(images: LeImage[] | undefined): string {
  const img = (images ?? []).find((i) => (i.license ?? "").toLowerCase() === "cc_by" && i.url);
  return img ? httpOrEmpty(img.url) : "";
}

export function normalizeLinkedEvent(e: LeEvent, citySlug?: string, tz = "Europe/Helsinki"): NormalizedEvent | null {
  const title = cleanText(pickLang(e.name), 300);
  if (!e.id || !title || e.deleted) return null;
  if (e.event_status === "EventCancelled" || e.event_status === "EventPostponed") return null;
  if (e.super_event_type === "recurring") return null; // series container; the sub-events are imported individually
  const start = parseLocalDateTime(e.start_time, null, tz);
  if (!start) return null;
  const end = parseLocalDateTime(e.end_time, null, tz);
  const loc = e.location ?? null;
  const coords = loc?.position?.coordinates;
  const locality = cleanText(loc?.address_locality?.fi ?? pickLang(loc?.address_locality), 80);
  const keywords = (e.keywords ?? []).map((k) => cleanText(pickLang(k.name), 60)).filter(Boolean);
  const description = cleanRichText(pickLang(e.description) || pickLang(e.short_description), 8000);
  const cls = classifyEvent({ title, categories: keywords, description });
  const offer = e.offers?.[0];
  const tags = [...new Set([...cls.tags, ...keywords.map((k) => k.toLowerCase())])];
  if ((e.audience_min_age ?? 0) >= 18) tags.push("age:18+");
  return {
    kind: "EVENT",
    externalId: e.id,
    title,
    description,
    category: cls.category,
    genres: [],
    tags: tags.slice(0, 30),
    startsAt: start,
    endsAt: end && end > start ? end : null,
    timezone: tz,
    venueName: cleanText(pickLang(loc?.name) || pickLang(e.location_extra_info), 300),
    address: cleanText([pickLang(loc?.street_address), [loc?.postal_code, pickLang(loc?.address_locality)].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: coords && Number.isFinite(coords[1]) ? coords[1] : null,
    lng: coords && Number.isFinite(coords[0]) ? coords[0] : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: !!offer?.is_free,
    ticketUrl: httpOrEmpty(pickLang(offer?.info_url, 2000)),
    externalUrl: httpOrEmpty(pickLang(e.info_url, 2000)) || httpOrEmpty(e["@id"]),
    imageUrl: reusableImage(e.images),
    recurrence: "",
    isAdult: cls.isAdult,
    // Events outside Helsinki (Espoo, Vantaa...) resolve to the nearest city by coordinates instead of the hint.
    citySlug: coords && locality && !/^(helsinki|helsingfors)$/i.test(locality) ? undefined : citySlug,
  };
}

export const LINKED_EVENTS_ENDPOINTS = ["https://api.hel.fi/linkedevents/v1/event/"] as const;

const configSchema = z.object({
  endpoint: z.enum(LINKED_EVENTS_ENDPOINTS).default(LINKED_EVENTS_ENDPOINTS[0]),
  citySlug: z.string().min(1).max(120).default("helsinki-fi"),
  /** Days ahead to import (the API holds ~10k upcoming events). */
  horizonDays: z.number().int().min(1).max(365).default(60),
  maxPages: z.number().int().min(1).max(100).default(50),
  pageSize: z.number().int().min(10).max(100).default(100),
});

export const linkedEvents: Connector = {
  id: "linked-events",
  name: "Linked Events (Helsinki)",
  entity: "EVENT",
  description: "City of Helsinki event API (concerts, culture, community, sports). CC BY 4.0; event_only images are not stored.",
  defaultConfig: { citySlug: "helsinki-fi", horizonDays: 60, maxPages: 50, pageSize: 100 },
  configSchema,
  license: "CC BY 4.0",
  licenseUrl: "https://dev.hel.fi/apis/linkedevents/",
  attribution: "Linked Events Helsinki API (City of Helsinki), CC BY 4.0",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const endDay = new Date(Date.now() + cfg.horizonDays * 86_400_000).toISOString().slice(0, 10);
    const p = new URLSearchParams({ start: "now", end: endDay, page_size: String(cfg.pageSize), include: "location,keywords", sort: "start_time", super_event_type: "none" });
    let next: string | null = `${cfg.endpoint}?${p}`;
    for (let page = 0; next && page < cfg.maxPages; page++) {
      if (!next.startsWith(cfg.endpoint)) break; // only follow pagination links on the allowlisted endpoint
      const data: { data?: unknown; meta?: { next?: string | null } } = await fetchJson(next, { minIntervalMs: 1000, signal: ctx.signal, label: "Linked Events" });
      const rows = requireArray(data.data, "data");
      if (rows.length) yield rows;
      next = data.meta?.next ?? null;
    }
  },
  normalize(raw, ctx) {
    return normalizeLinkedEvent(raw as LeEvent, ctx.city?.slug ?? String(ctx.config.citySlug));
  },
};
