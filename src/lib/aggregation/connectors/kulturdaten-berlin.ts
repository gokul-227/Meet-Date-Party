// kulturdaten.berlin (Technologiestiftung Berlin / Senatsverwaltung für Kultur) public events API, key-free.
// Events reference an Attraction (title, description, tags, website) and a Location (name, address) by id, so a
// run first pages through all locations and attractions (pageSize 500), then streams the events enriched with both.
// Verified live 2026-12-04: ~14,000 upcoming events (largely the Berlin Bezirkskalender), ~26,600 attractions,
// ~3,700 locations; locations carry no coordinates. The platform states it is built on Open Data principles and
// that the data is freely accessible to everyone via the API, but no explicit data licence is published, so
// commercialUse stays UNVERIFIED until kontakt@kulturdaten.berlin confirms one.
import { z } from "zod";
import { classifyEvent } from "../classify";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";
import { plainEventText } from "@/lib/plain-event-text";

export const KULTURDATEN_API = "https://api-v2.kulturdaten.berlin/api";

type Lang = { de?: string; en?: string } | null | undefined;
type Ref = { referenceId?: string; referenceLabel?: Lang };
export type KdAttraction = { identifier?: string; title?: Lang; description?: Lang; website?: string; tags?: string[]; externalLinks?: { url?: string }[]; status?: string };
export type KdLocation = { identifier?: string; title?: Lang; isVirtual?: boolean; borough?: string; address?: { streetAddress?: string; postalCode?: string; addressLocality?: string } };
export type KdEvent = {
  identifier?: string; status?: string; scheduleStatus?: string;
  schedule?: { startDate?: string; endDate?: string; startTime?: string; endTime?: string };
  attractions?: Ref[]; locations?: Ref[]; admission?: { ticketType?: string };
  _attraction?: KdAttraction | null; _location?: KdLocation | null;
};

const lang = (v: Lang) => v?.de || v?.en || "";
const webUrl = (v: unknown) => {
  const s = cleanText(v, 2000);
  return httpOrEmpty(/^www\.|^[a-z0-9-]+\.[a-z]{2,}(\/|$)/i.test(s) ? `https://${s}` : s);
};

function localDate(date: string | undefined, time: string | undefined, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  if (!m) return null;
  const t = /^(\d{2}):(\d{2})/.exec(time ?? "");
  const d = zonedToUtc(+m[1]!, +m[2]!, +m[3]!, t ? +t[1]! : 0, t ? +t[2]! : 0, 0, tz);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function normalizeKulturdaten(e: KdEvent, opts: { citySlug: string; now?: Date }): NormalizedEvent | null {
  const a = e._attraction ?? null, l = e._location ?? null;
  const title = cleanText(lang(a?.title) || lang(e.attractions?.[0]?.referenceLabel), 300);
  if (!e.identifier || !title) return null;
  if (e.status && e.status !== "event.published") return null;
  if (/cancel|postpon|archiv/i.test(e.scheduleStatus ?? "")) return null;
  const tz = "Europe/Berlin";
  const start = localDate(e.schedule?.startDate, e.schedule?.startTime, tz);
  if (!start) return null;
  let end = localDate(e.schedule?.endDate ?? e.schedule?.startDate, e.schedule?.endTime, tz);
  if (end && end <= start) end = null;
  if ((end ?? start) < (opts.now ?? new Date(Date.now() - 24 * 3600_000))) return null;
  const categories = (a?.tags ?? []).map((t) => cleanText(t.replace(/^attraction\.category\./, "").replace(/([a-z])([A-Z])/g, "$1 $2"), 60)).filter(Boolean);
  const description = cleanRichText(plainEventText(lang(a?.description)), 8000);
  const cls = classifyEvent({ title, categories, description });
  const addr = l?.address;
  return {
    kind: "EVENT",
    externalId: e.identifier,
    title,
    description,
    category: cls.category,
    genres: [],
    tags: [...new Set([...cls.tags, ...categories.map((c) => c.toLowerCase())])].slice(0, 30),
    startsAt: start,
    endsAt: end,
    timezone: tz,
    venueName: cleanText(lang(l?.title) || lang(e.locations?.[0]?.referenceLabel), 300),
    address: cleanText([addr?.streetAddress, [addr?.postalCode, addr?.addressLocality].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: null,
    lng: null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: e.admission?.ticketType === "ticketType.freeOfCharge",
    ticketUrl: "",
    externalUrl: webUrl(a?.website) || webUrl(a?.externalLinks?.[0]?.url),
    imageUrl: "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug: opts.citySlug,
  };
}

const configSchema = z.object({
  citySlug: z.string().min(1).max(120).default("berlin-de"),
  maxEvents: z.number().int().min(500).max(50_000).default(20_000),
});

async function* pages<T>(kind: string, key: string, max: number, signal?: AbortSignal): AsyncGenerator<T[]> {
  for (let page = 1; (page - 1) * 500 < max; page++) {
    const d = await fetchJson<{ data?: Record<string, unknown> }>(`${KULTURDATEN_API}/${kind}?pageSize=500&page=${page}`, { minIntervalMs: 300, signal, label: `kulturdaten.berlin ${kind}` });
    const rows = requireArray(d.data?.[key], key) as T[];
    if (rows.length) yield rows;
    if (rows.length < 500) break;
  }
}

export const kulturdatenBerlin: Connector = {
  id: "kulturdaten-berlin",
  name: "kulturdaten.berlin events (Berlin open culture data)",
  entity: "EVENT",
  description: "Upcoming Berlin cultural events from the kulturdaten.berlin open API (district calendars, libraries, museums, theatres).",
  defaultConfig: { citySlug: "berlin-de", maxEvents: 20_000 },
  configSchema,
  license: "Open Data (no explicit licence published; UNVERIFIED)",
  licenseUrl: "https://kulturdaten.berlin/",
  attribution: "kulturdaten.berlin – Technologiestiftung Berlin / Senatsverwaltung für Kultur und Gesellschaftlichen Zusammenhalt",
  commercialUse: "UNVERIFIED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const locations = new Map<string, KdLocation>(), attractions = new Map<string, KdAttraction>();
    for await (const rows of pages<KdLocation>("locations", "locations", 50_000, ctx.signal)) for (const r of rows) if (r.identifier) locations.set(r.identifier, r);
    for await (const rows of pages<KdAttraction>("attractions", "attractions", 100_000, ctx.signal)) for (const r of rows) if (r.identifier) attractions.set(r.identifier, r);
    ctx.log("info", "kulturdaten lookups loaded", { locations: locations.size, attractions: attractions.size });
    for await (const rows of pages<KdEvent>("events", "events", cfg.maxEvents, ctx.signal)) {
      yield rows.map((e) => ({
        ...e,
        _attraction: attractions.get(e.attractions?.[0]?.referenceId ?? "") ?? null,
        _location: locations.get(e.locations?.[0]?.referenceId ?? "") ?? null,
      }));
    }
  },
  normalize(raw, ctx) {
    return normalizeKulturdaten(raw as KdEvent, { citySlug: ctx.city?.slug ?? String(ctx.config.citySlug) });
  },
};
