// Lisbon "Agenda Cultural de Lisboa" (Câmara Municipal de Lisboa, Lisboa Aberta open data), key-free.
// The open-data resource is the AgendaLX WordPress REST endpoint (dados.cm-lisboa.pt / dados.gov.pt dataset
// "agenda-cultural-de-lisboa", CC BY 4.0). Paged 50 per page; ~450 current records verified live 2026-12-04.
// StartDate is already clipped to today for running items; LastDate is the last occurrence.
// Images stay off by default: event photos are third-party credited and not clearly covered by the licence.
import { z } from "zod";
import { classifyEvent } from "../classify";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";

export const AGENDALX_API = "https://www.agendalx.pt/wp-json/agendalx/v1/events";

type Term = { name?: string };
export type LxEvent = {
  id?: number; title?: { rendered?: string }; subtitle?: string; subject?: string | null; string_times?: string;
  description?: string[] | string; venue?: Record<string, Term> | Term[] | null; categories_name_list?: Record<string, Term> | Term[] | null;
  tags_name_list?: Record<string, Term> | Term[] | null; link?: string; featured_media_large?: string;
  StartDate?: string; LastDate?: string; price_cat?: string;
};

const TZ = "Europe/Lisbon";
const terms = (v: LxEvent["venue"]) => (v ? Object.values(v).map((t) => cleanText(t?.name, 60)).filter(Boolean) : []);

function lxDate(v: string | undefined, time?: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? "");
  if (!m) return null;
  const t = /^\s*(\d{1,2})h(\d{2})?/.exec(time ?? "");
  const d = zonedToUtc(+m[1]!, +m[2]!, +m[3]!, t ? +t[1]! : 0, t?.[2] ? +t[2] : 0, 0, TZ);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function normalizeLisbon(r: LxEvent, opts: { citySlug: string; now?: Date; includeImages?: boolean }): NormalizedEvent | null {
  const title = cleanText(cleanRichText(r.title?.rendered, 300), 300);
  const start = lxDate(r.StartDate, r.string_times);
  if (!r.id || !title || !start) return null;
  let end = lxDate(r.LastDate);
  if (end) end = new Date(end.getTime() + 24 * 3600_000 - 60_000); // end of the last day
  if (end && end <= start) end = null;
  if ((end ?? start) < (opts.now ?? new Date())) return null;
  const categories = [...(r.subject ?? "").split(",").map((s) => cleanText(s, 60)), ...terms(r.categories_name_list), ...terms(r.tags_name_list)].filter(Boolean);
  const desc = Array.isArray(r.description) ? r.description.join("\n") : r.description;
  const description = cleanRichText([r.subtitle, desc].filter(Boolean).join("\n"), 8000);
  const cls = classifyEvent({ title, categories, description });
  return {
    kind: "EVENT",
    externalId: String(r.id),
    title,
    description,
    category: cls.category,
    genres: [],
    tags: [...new Set([...cls.tags, ...categories.map((c) => c.toLowerCase())])].slice(0, 30),
    startsAt: start,
    endsAt: end,
    timezone: TZ,
    venueName: cleanText(terms(r.venue).join(", "), 300),
    address: "",
    lat: null,
    lng: null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: r.price_cat === "free",
    ticketUrl: "",
    externalUrl: httpOrEmpty(r.link),
    imageUrl: opts.includeImages ? httpOrEmpty(r.featured_media_large) : "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug: opts.citySlug,
  };
}

const configSchema = z.object({
  citySlug: z.string().min(1).max(120).default("lisbon-pt"),
  maxPages: z.number().int().min(1).max(200).default(60),
  includeImages: z.boolean().default(false),
});

export const lisbonAgenda: Connector = {
  id: "lisbon-agenda",
  name: "Agenda Cultural de Lisboa (CML open data)",
  entity: "EVENT",
  description: "Current and upcoming cultural agenda of the Câmara Municipal de Lisboa (exhibitions, concerts, theatre, guided tours).",
  defaultConfig: { citySlug: "lisbon-pt", maxPages: 60, includeImages: false },
  configSchema,
  license: "CC BY 4.0",
  licenseUrl: "https://dados.gov.pt/pt/datasets/agenda-cultural-de-lisboa/",
  attribution: "Câmara Municipal de Lisboa – Agenda Cultural de Lisboa (agendalx.pt, Lisboa Aberta), CC BY 4.0",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    for (let page = 1; page <= cfg.maxPages; page++) {
      const rows = requireArray(await fetchJson(`${AGENDALX_API}?per_page=50&page=${page}`, { minIntervalMs: 1000, signal: ctx.signal, label: "AgendaLX" }), "events");
      if (rows.length) yield rows;
      if (rows.length < 50) break;
    }
  },
  normalize(raw, ctx) {
    return normalizeLisbon(raw as LxEvent, { citySlug: ctx.city?.slug ?? String(ctx.config.citySlug), includeImages: ctx.config.includeImages === true });
  },
};
