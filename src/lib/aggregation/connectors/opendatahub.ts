// Open Data Hub South Tyrol tourism events (https://tourism.api.opendatahub.com/v1/Event). Only records whose
// LicenseInfo.License is CC0 and ClosedData=false are imported (enforced server-side via rawfilter AND again in
// normalize). Images are kept only when the image itself is CC0. Verified live 2026-12-04 (~2,600 upcoming CC0).
import { z } from "zod";
import { classifyEvent } from "../classify";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import { parseLocalDateTime } from "./opendatasoft";

export const ODH_API = "https://tourism.api.opendatahub.com/v1/Event";
type Detail = { Title?: string | null; BaseText?: string | null; IntroText?: string | null };
type Contact = { Address?: string | null; City?: string | null; ZipCode?: string | null; CompanyName?: string | null; Url?: string | null };
export type OdhEvent = {
  Id?: string; Active?: boolean; Detail?: Record<string, Detail | null>; DateBegin?: string | null; DateEnd?: string | null;
  DateBeginUTC?: number | null; DateEndUTC?: number | null; Latitude?: number | null; Longitude?: number | null;
  LicenseInfo?: { License?: string | null; ClosedData?: boolean | null } | null; ContactInfos?: Record<string, Contact | null> | null;
  ImageGallery?: { ImageUrl?: string | null; License?: string | null }[] | null; EventUrls?: { Url?: Record<string, string> | null }[] | null;
  Tags?: { Name?: string | null }[] | null; TagIds?: string[] | null;
};

const pick = <T,>(m: Record<string, T | null> | null | undefined): T | null => (m ? (m.en ?? m.it ?? m.de ?? Object.values(m).find(Boolean) ?? null) : null);

export const isOdhCc0 = (e: OdhEvent) => (e.LicenseInfo?.License ?? "").toUpperCase() === "CC0" && e.LicenseInfo?.ClosedData !== true;

export function normalizeOdhEvent(e: OdhEvent, fallbackCitySlug?: string): NormalizedEvent | null {
  if (!e.Id || e.Active === false || !isOdhCc0(e)) return null;
  const d = pick(e.Detail ?? null);
  const title = cleanText(d?.Title, 300);
  const start = typeof e.DateBeginUTC === "number" ? new Date(e.DateBeginUTC) : parseLocalDateTime(e.DateBegin, null, "Europe/Rome");
  if (!title || !start || Number.isNaN(start.getTime())) return null;
  const end = typeof e.DateEndUTC === "number" ? new Date(e.DateEndUTC) : parseLocalDateTime(e.DateEnd, null, "Europe/Rome");
  const c = pick(e.ContactInfos ?? null);
  const hasGeo = typeof e.Latitude === "number" && typeof e.Longitude === "number" && !(e.Latitude === 0 && e.Longitude === 0);
  const categories = [...(e.Tags ?? []).map((t) => cleanText(t.Name, 60)), ...(e.TagIds ?? []).map((t) => cleanText(t, 60))].filter(Boolean);
  const description = cleanRichText(d?.BaseText || d?.IntroText, 8000);
  const cls = classifyEvent({ title, categories, description });
  const img = (e.ImageGallery ?? []).find((i) => (i.License ?? "").toUpperCase() === "CC0" && i.ImageUrl);
  return {
    kind: "EVENT",
    externalId: e.Id,
    title,
    description,
    category: cls.category,
    genres: [],
    tags: [...new Set([...cls.tags, ...categories.map((x) => x.toLowerCase())])].slice(0, 30),
    startsAt: start,
    endsAt: end && !Number.isNaN(end.getTime()) && end > start ? end : null,
    timezone: "Europe/Rome",
    venueName: cleanText(c?.CompanyName, 300),
    address: cleanText([c?.Address, [c?.ZipCode, c?.City].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: hasGeo ? e.Latitude! : null,
    lng: hasGeo ? e.Longitude! : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: false,
    ticketUrl: "",
    externalUrl: httpOrEmpty(pick(e.EventUrls?.[0]?.Url ?? null)) || httpOrEmpty(c?.Url),
    imageUrl: img ? httpOrEmpty(img.ImageUrl) : "",
    recurrence: "",
    isAdult: cls.isAdult,
    // Regional source: resolve the nearest city from coordinates; the fallback hint is only used without them.
    citySlug: hasGeo ? undefined : fallbackCitySlug,
  };
}

const configSchema = z.object({
  fallbackCitySlug: z.string().min(1).max(120).default("bolzano-it"),
  maxPages: z.number().int().min(1).max(50).default(10),
  pageSize: z.number().int().min(10).max(200).default(200),
});

export const openDataHubEvents: Connector = {
  id: "opendatahub-events",
  name: "Open Data Hub South Tyrol events (CC0 only)",
  entity: "EVENT",
  description: "South Tyrol (IT) tourism events from the Open Data Hub; only CC0 records are imported.",
  defaultConfig: { fallbackCitySlug: "bolzano-it", maxPages: 10, pageSize: 200 },
  configSchema,
  license: "CC0 1.0 (per record; non-CC0 records skipped)",
  licenseUrl: "https://opendatahub.com/licenses/",
  attribution: "Open Data Hub – NOI Techpark South Tyrol (CC0 records)",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const today = new Date().toISOString().slice(0, 10);
    for (let page = 1; page <= cfg.maxPages; page++) {
      const p = new URLSearchParams({
        pagesize: String(cfg.pageSize), pagenumber: String(page), begindate: today, active: "true", rawfilter: "eq(LicenseInfo.License,'CC0')",
      });
      const data = await fetchJson<{ Items?: unknown; TotalPages?: number }>(`${ODH_API}?${p}`, { minIntervalMs: 1000, timeoutMs: 90_000, signal: ctx.signal, label: "Open Data Hub" });
      const rows = requireArray(data.Items, "Items");
      if (rows.length) yield rows;
      if (!rows.length || page >= (data.TotalPages ?? 0)) break;
    }
  },
  normalize(raw, ctx) {
    return normalizeOdhEvent(raw as OdhEvent, String(ctx.config.fallbackCitySlug));
  },
};
