// Madrid "Agenda de actividades y eventos" (Ayuntamiento de Madrid open data portal, datos.madrid.es), key-free.
// One JSON-LD download (~3 MB, ~1,500 activities covering the next 100 days) per run; verified live 2026-12-04.
// Licence: CC BY 4.0 per the dataset page (https://datos.madrid.es/dataset/206974-0-agenda-eventos-culturales-100).
import { z } from "zod";
import { classifyEvent } from "../classify";
import { politeFetch } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";

export const MADRID_AGENDA_URL = "https://datos.madrid.es/egob/catalogo/206974-0-agenda-eventos-culturales-100.json";

export type MadridEvent = {
  "@type"?: string; id?: string; title?: string; description?: string; free?: number | string; price?: string;
  dtstart?: string; dtend?: string; link?: string; "event-location"?: string; audience?: string;
  address?: { area?: { locality?: string; "postal-code"?: string; "street-address"?: string } };
  location?: { latitude?: number; longitude?: number };
  recurrence?: { days?: string; frequency?: string; interval?: number };
};

const TZ = "Europe/Madrid";
function madridDate(v: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(v ?? "");
  if (!m) return null;
  const d = zonedToUtc(+m[1]!, +m[2]!, +m[3]!, m[4] ? +m[4] : 0, m[5] ? +m[5] : 0, 0, TZ);
  return Number.isNaN(d.getTime()) ? null : d;
}
const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

export function normalizeMadrid(r: MadridEvent, opts: { citySlug: string; now?: Date }): NormalizedEvent | null {
  const title = cleanText(r.title, 300);
  const start = madridDate(r.dtstart);
  if (!r.id || !title || !start) return null;
  let end = madridDate(r.dtend);
  if (end && end <= start) end = null;
  if ((end ?? start) < (opts.now ?? new Date())) return null;
  const type = cleanText((r["@type"] ?? "").split("/").pop()?.replace(/([a-z])([A-Z])/g, "$1 $2"), 60);
  const categories = [type, ...(r.audience ?? "").split(",").map((s) => cleanText(s, 60))].filter(Boolean);
  const description = cleanRichText(r.description, 8000);
  const cls = classifyEvent({ title, categories, description });
  const area = r.address?.area;
  const lat = r.location?.latitude, lng = r.location?.longitude;
  const geoOk = typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const rec = r.recurrence?.frequency ? cleanText(`FREQ=${r.recurrence.frequency.toUpperCase()}${r.recurrence.interval ? `;INTERVAL=${r.recurrence.interval}` : ""}${r.recurrence.days ? `;BYDAY=${r.recurrence.days}` : ""}`, 1000) : "";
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
    venueName: cleanText(r["event-location"], 300),
    address: cleanText([area?.["street-address"] ? titleCase(area["street-address"]) : "", [area?.["postal-code"], area?.locality ? titleCase(area.locality) : ""].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: geoOk ? lat : null,
    lng: geoOk ? lng : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: String(r.free) === "1",
    ticketUrl: "",
    externalUrl: httpOrEmpty(r.link).replace(/^http:\/\//i, "https://"),
    imageUrl: "",
    recurrence: rec,
    isAdult: cls.isAdult,
    citySlug: opts.citySlug,
  };
}

const configSchema = z.object({ citySlug: z.string().min(1).max(120).default("madrid-es") });

export const madridAgenda: Connector = {
  id: "madrid-agenda",
  name: "Madrid agenda de actividades (datos.madrid.es)",
  entity: "EVENT",
  description: "Upcoming cultural and leisure activities of the Ayuntamiento de Madrid (next 100 days).",
  defaultConfig: { citySlug: "madrid-es" },
  configSchema,
  license: "CC BY 4.0",
  licenseUrl: "https://datos.madrid.es/dataset/206974-0-agenda-eventos-culturales-100",
  attribution: "Fuente: www.madrid.es – Ayuntamiento de Madrid, Agenda de actividades y eventos (datos.madrid.es), CC BY 4.0",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const res = await politeFetch(MADRID_AGENDA_URL, { timeoutMs: 120_000, retries: 2, signal: ctx.signal, label: "Madrid open data", headers: { Accept: "application/json" } });
    let data: { "@graph"?: unknown };
    try {
      data = JSON.parse(await res.text());
    } catch {
      throw new SourceFetchError("Madrid open data: malformed JSON");
    }
    const rows = data["@graph"];
    if (!Array.isArray(rows)) throw new SourceFetchError("Unexpected payload shape (@graph is not a list).");
    for (let i = 0; i < rows.length; i += 500) yield rows.slice(i, i + 500);
  },
  normalize(raw, ctx) {
    return normalizeMadrid(raw as MadridEvent, { citySlug: ctx.city?.slug ?? String(ctx.config.citySlug) });
  },
};
