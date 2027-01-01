// Barcelona "Agenda cultural" (Ajuntament de Barcelona open data, CKAN), CC BY 4.0.
// One JSON download (~200 MB, ~5,500 records) per run; records verified live 2026-12-04 (name, body, start_date,
// end_date, geo_epgs_4326_latlon, addresses[], classifications_data[], values[], image_data, event_status).
// Images are off by default: the dataset licence does not state that third-party event photos are covered.
import { z } from "zod";
import { classifyEvent } from "../classify";
import { politeFetch } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";
import { streamObjects } from "./world-agendas";

export const BCN_AGENDA_URL =
  "https://opendata-ajuntament.barcelona.cat/data/dataset/2767159c-1c98-46b8-a686-2b25b40cb053/resource/59b9c807-f6c1-4c10-ac51-1ace65485079/download";

type BcnAddress = { place?: string | null; address_name?: string | null; roadtype_name?: string | null; street_number_1?: string | null; zip_code?: string | null; town?: string | null; main_address?: boolean };
export type BcnRecord = {
  register_id?: number | string; name?: string; body?: string | null; start_date?: string | null; end_date?: string | null;
  status?: string; event_status?: string | null; event_status_name?: string | null;
  geo_epgs_4326_latlon?: { lat?: number; lon?: number } | null; addresses?: BcnAddress[] | null;
  classifications_data?: { name?: string }[] | null; secondary_filters_data?: { name?: string }[] | null;
  values?: { url_value?: string | null }[] | null; image_data?: { image?: string | null } | null;
};

export function normalizeBcn(r: BcnRecord, opts: { citySlug: string; now?: Date; includeImages?: boolean }): NormalizedEvent | null {
  const title = cleanText(r.name, 300);
  const start = r.start_date ? new Date(r.start_date) : null;
  if (!r.register_id || !title || !start || Number.isNaN(start.getTime())) return null;
  if (r.status && r.status !== "published") return null;
  if (/cancel|anul|suspes|suspend/i.test(`${r.event_status ?? ""} ${r.event_status_name ?? ""}`)) return null;
  const end = r.end_date ? new Date(r.end_date) : null;
  const now = opts.now ?? new Date();
  if ((end && !Number.isNaN(end.getTime()) ? end : start) < now) return null; // past
  const addr = r.addresses?.find((a) => a.main_address) ?? r.addresses?.[0];
  const street = [addr?.roadtype_name, addr?.address_name, addr?.street_number_1].filter(Boolean).join(" ");
  const categories = [...(r.classifications_data ?? []), ...(r.secondary_filters_data ?? [])].map((c) => cleanText(c.name, 60)).filter(Boolean);
  const description = cleanRichText(r.body, 8000);
  const cls = classifyEvent({ title, categories, description });
  const lat = r.geo_epgs_4326_latlon?.lat, lng = r.geo_epgs_4326_latlon?.lon;
  const link = (r.values ?? []).map((v) => httpOrEmpty(v.url_value)).find(Boolean) ?? "";
  return {
    kind: "EVENT",
    externalId: String(r.register_id),
    title,
    description,
    category: cls.category,
    genres: [],
    tags: [...new Set([...cls.tags, ...categories.map((c) => c.toLowerCase())])].slice(0, 30),
    startsAt: start,
    endsAt: end && !Number.isNaN(end.getTime()) && end > start ? end : null,
    timezone: "Europe/Madrid",
    venueName: cleanText(addr?.place, 300),
    address: cleanText([street, [addr?.zip_code, addr?.town].filter(Boolean).join(" ")].filter(Boolean).join(", "), 400),
    lat: typeof lat === "number" && Math.abs(lat) <= 90 ? lat : null,
    lng: typeof lng === "number" && Math.abs(lng) <= 180 ? lng : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: /gratu[iï]t|free/i.test(categories.join(" ")),
    ticketUrl: "",
    externalUrl: link,
    imageUrl: opts.includeImages ? httpOrEmpty(r.image_data?.image) : "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug: opts.citySlug,
  };
}

const configSchema = z.object({
  citySlug: z.string().min(1).max(120).default("barcelona-es"),
  includeImages: z.boolean().default(false),
});

export const barcelonaAgenda: Connector = {
  id: "barcelona-agenda",
  name: "Barcelona Agenda cultural (open data)",
  entity: "EVENT",
  description: "Upcoming cultural agenda of the Ajuntament de Barcelona (concerts, theatre, exhibitions, workshops, festivals).",
  defaultConfig: { citySlug: "barcelona-es", includeImages: false },
  configSchema,
  license: "CC BY 4.0",
  licenseUrl: "https://opendata-ajuntament.barcelona.cat/data/en/dataset/agenda-cultural",
  attribution: "Ajuntament de Barcelona – Agenda cultural (opendata-ajuntament.barcelona.cat), CC BY 4.0",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const res = await politeFetch(BCN_AGENDA_URL, { timeoutMs: 300_000, retries: 2, signal: ctx.signal, label: "Barcelona open data", headers: { Accept: "application/json" } });
    if (!res.body) throw new SourceFetchError("Barcelona open data: empty answer.");
    // About 200 MB: read record by record, because the whole file does not fit into the memory of an import.
    let page: unknown[] = [], seen = 0;
    for await (const record of streamObjects(res.body.pipeThrough(new TextDecoderStream()) as unknown as AsyncIterable<string>)) {
      seen++;
      page.push(record);
      if (page.length === 200) { yield page; page = []; }
    }
    if (page.length) yield page;
    if (!seen) throw new SourceFetchError("Unexpected payload shape (agenda is not a list).");
  },
  normalize(raw, ctx) {
    return normalizeBcn(raw as BcnRecord, { citySlug: ctx.city?.slug ?? String(ctx.config.citySlug), includeImages: ctx.config.includeImages === true });
  },
};
