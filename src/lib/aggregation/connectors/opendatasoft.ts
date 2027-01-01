// Generic Opendatasoft (Explore API v2.1) events connector: any ODS portal + dataset + field mapping.
// Licence and attribution differ per dataset, so they are stored on each DataSource row (see SEED_SOURCES);
// the connector itself declares none and a source without a recorded licence refuses to run.
// Presets verified live 2026-12-04: Nantes Métropole (agenda v3), Bordeaux Métropole (met_agenda, OpenAgenda
// schema), Toulouse Métropole (agenda des manifestations culturelles).
import { z } from "zod";
import { classifyEvent } from "../classify";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";

const field = z.string().regex(/^[A-Za-z0-9_.]+$/).max(80);
export const odsMappingSchema = z.object({
  id: field,
  title: field,
  description: z.array(field).max(4).default([]),
  /** ISO datetime, or a date (YYYY-MM-DD) combined with startTime (HH:MM) in the source timezone. */
  start: field,
  startTime: field.optional(),
  end: field.optional(),
  endTime: field.optional(),
  /** Object field with {lat, lon} (ODS geo_point_2d), or separate lat/lng fields. */
  geo: field.optional(),
  lat: field.optional(),
  lng: field.optional(),
  venueName: field.optional(),
  address: z.array(field).max(5).default([]),
  url: field.optional(),
  ticketUrl: field.optional(),
  image: field.optional(),
  /** Fields holding categories/keywords (arrays or ;/,-separated strings); fed to the classifier and tags. */
  categories: z.array(field).max(6).default([]),
  free: field.optional(),
  /** Values of `free` that mean free entry (compared case-insensitively). */
  freeValues: z.array(z.string().max(40)).max(10).default(["oui", "gratuit", "true", "yes", "1"]),
  cancelled: field.optional(),
  cancelledValues: z.array(z.string().max(40)).max(10).default(["oui", "true", "yes", "1", "annulé", "cancelled"]),
});
export type OdsMapping = z.infer<typeof odsMappingSchema>;

const configSchema = z.object({
  /** Portal origin, https only, e.g. https://data.nantesmetropole.fr */
  baseUrl: z.string().regex(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i),
  dataset: z.string().regex(/^[A-Za-z0-9_-]+$/).max(200),
  /** ODSQL where clause selecting upcoming rows, e.g. "date >= now()". */
  where: z.string().max(1000).default(""),
  orderBy: z.string().regex(/^[A-Za-z0-9_ ,.-]*$/).max(200).default(""),
  timezone: z.string().max(64).default("Europe/Paris"),
  /** null = no fixed city: every event goes to the nearest city by its coordinates. */
  citySlug: z.string().min(1).max(120).nullish(),
  maxRecords: z.number().int().min(100).max(9900).default(2000),
  /** Images are often third-party credited; only store them when the dataset licence clearly covers them. */
  includeImages: z.boolean().default(false),
  mapping: odsMappingSchema,
});
export type OdsConfig = z.infer<typeof configSchema>;

/** Reads a dotted path from a record (ODS field names never contain dots, so dots mean nesting). */
export function getPath(r: Record<string, unknown>, path: string | undefined): unknown {
  if (!path) return undefined;
  let v: unknown = r;
  for (const k of path.split(".")) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  return v;
}

function listOf(v: unknown): string[] {
  if (Array.isArray(v)) return v.flatMap(listOf);
  if (v === null || v === undefined || typeof v === "object") return [];
  return String(v).split(/[;|]/).map((s) => cleanText(s, 60)).filter(Boolean);
}

/** ISO datetime → Date; bare date (+ optional HH:MM) → local wall-clock time in tz. */
export function parseLocalDateTime(dateV: unknown, timeV: unknown, tz: string): Date | null {
  if (dateV === null || dateV === undefined || dateV === "") return null;
  const s = String(dateV);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const t = /^(\d{1,2})[:h](\d{2})/.exec(String(timeV ?? ""));
    const d = zonedToUtc(+m[1]!, +m[2]!, +m[3]!, t ? +t[1]! : 0, t ? +t[2]! : 0, 0, tz);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(+v) ? +v : null);
const url = (v: unknown) => {
  const s = cleanText(v, 2000);
  if (!s) return "";
  return httpOrEmpty(/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(s) ? `https://${s}` : s);
};

export function normalizeOdsRecord(r: Record<string, unknown>, cfg: Pick<OdsConfig, "mapping" | "timezone" | "citySlug" | "includeImages">): NormalizedEvent | null {
  const m = cfg.mapping;
  const id = cleanText(getPath(r, m.id), 200);
  const title = cleanText(getPath(r, m.title), 300);
  const start = parseLocalDateTime(getPath(r, m.start), getPath(r, m.startTime), cfg.timezone);
  if (!id || !title || !start) return null;
  if (m.cancelled) {
    const c = cleanText(getPath(r, m.cancelled), 40).toLowerCase();
    if (c && m.cancelledValues.some((v) => v.toLowerCase() === c)) return null;
  }
  let end = m.end ? parseLocalDateTime(getPath(r, m.end), getPath(r, m.endTime), cfg.timezone) : null;
  if (!end && m.endTime && m.start) end = parseLocalDateTime(getPath(r, m.start), getPath(r, m.endTime), cfg.timezone);
  const geo = getPath(r, m.geo) as { lat?: unknown; lon?: unknown } | undefined;
  const lat = num(geo?.lat ?? getPath(r, m.lat)), lng = num(geo?.lon ?? getPath(r, m.lng));
  const validGeo = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const categories = m.categories.flatMap((f) => listOf(getPath(r, f)));
  const description = cleanRichText(m.description.map((f) => getPath(r, f)).filter((v) => typeof v === "string" && v).join("\n"), 8000);
  const cls = classifyEvent({ title, categories, description });
  const freeV = cleanText(getPath(r, m.free), 40).toLowerCase();
  return {
    kind: "EVENT",
    externalId: id,
    title,
    description,
    category: cls.category,
    genres: [],
    tags: [...new Set([...cls.tags, ...categories.map((c) => c.toLowerCase())])].slice(0, 30),
    startsAt: start,
    endsAt: end && end > start ? end : null,
    timezone: cfg.citySlug ? cfg.timezone : undefined, // without a fixed city the nearest city's zone applies
    venueName: cleanText(getPath(r, m.venueName), 300),
    address: cleanText([...new Set(m.address.map((f) => cleanText(getPath(r, f), 200)).filter(Boolean))].join(", "), 400),
    lat: validGeo ? lat : null,
    lng: validGeo ? lng : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: !!freeV && m.freeValues.some((v) => v.toLowerCase() === freeV),
    ticketUrl: url(getPath(r, m.ticketUrl)),
    externalUrl: url(getPath(r, m.url)),
    imageUrl: cfg.includeImages ? url(getPath(r, m.image)) : "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug: cfg.citySlug ?? undefined,
  };
}

/** OpenAgenda export schema (used by many ODS portals, e.g. Bordeaux met_agenda, public "evenements-publics-openagenda"). */
export const OPENAGENDA_MAPPING: OdsMapping = odsMappingSchema.parse({
  id: "uid", title: "title_fr", description: ["description_fr", "longdescription_fr"], start: "firstdate_begin", end: "firstdate_end",
  geo: "location_coordinates", venueName: "location_name", address: ["location_address"],
  categories: ["keywords_fr"],
});

/** Ready-made configs for French city portals (licences checked on the dataset pages 2026-12-04). */
export const ODS_PRESETS: Record<string, { config: OdsConfig; license: string; licenseUrl: string; attribution: string; name: string }> = {
  "ods-nantes": {
    name: "Nantes Métropole agenda (Opendatasoft)",
    license: "Licence Ouverte (Etalab)",
    licenseUrl: "https://www.etalab.gouv.fr/licence-ouverte-open-licence",
    attribution: "Nantes Métropole – Agenda des événements (data.nantesmetropole.fr), Licence Ouverte",
    config: configSchema.parse({
      baseUrl: "https://data.nantesmetropole.fr", dataset: "244400404_agenda-evenements-nantes-metropole_v3", where: "date >= now()",
      orderBy: "date asc", citySlug: "nantes-fr", maxRecords: 2000, includeImages: false,
      mapping: {
        id: "id_agenda_in", title: "nom", description: ["description"], start: "date", startTime: "heure_debut", endTime: "heure_fin",
        geo: "location_latlong", venueName: "lieu", address: ["adresse"], url: "url_site", ticketUrl: "lien_agenda", image: "media_url",
        categories: ["types_libelles", "themes_libelles"], free: "gratuit", cancelled: "annule",
      },
    }),
  },
  "ods-bordeaux": {
    name: "Bordeaux Métropole agenda (Opendatasoft / OpenAgenda)",
    license: "Licence Ouverte (Etalab)",
    licenseUrl: "https://www.etalab.gouv.fr/wp-content/uploads/2014/05/Licence_Ouverte.pdf",
    attribution: "Bordeaux Métropole – Agenda (opendata.bordeaux-metropole.fr, via OpenAgenda), Licence Ouverte",
    config: configSchema.parse({
      baseUrl: "https://opendata.bordeaux-metropole.fr", dataset: "met_agenda", where: "lastdate_end >= now()", orderBy: "firstdate_begin asc",
      citySlug: "bordeaux-fr", maxRecords: 2000, mapping: OPENAGENDA_MAPPING,
    }),
  },
  "ods-toulouse": {
    name: "Toulouse Métropole cultural agenda (Opendatasoft)",
    license: "Licence Ouverte v2.0 (Etalab)",
    licenseUrl: "https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf",
    attribution: "Toulouse Métropole – Agenda des manifestations culturelles (data.toulouse-metropole.fr), Licence Ouverte v2.0",
    config: configSchema.parse({
      baseUrl: "https://data.toulouse-metropole.fr", dataset: "agenda-des-manifestations-culturelles-so-toulouse", where: "date_fin >= now()",
      orderBy: "date_debut asc", citySlug: "toulouse-fr", maxRecords: 2000,
      mapping: {
        id: "identifiant", title: "nom_de_la_manifestation", description: ["descriptif_court", "descriptif_long"], start: "date_debut", end: "date_fin",
        geo: "geo_point", venueName: "lieu_nom", address: ["lieu_adresse_2", "code_postal", "commune"], ticketUrl: "reservation_site_internet",
        categories: ["type_de_manifestation", "categorie_de_la_manifestation", "theme_de_la_manifestation"], free: "manifestation_gratuite",
      },
    }),
  },
};

ODS_PRESETS["ods-brisbane"] = {
  name: "Brisbane City Council events (Opendatasoft)",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "Brisbane City Council – Council events (data.brisbane.qld.gov.au), CC BY 4.0",
  config: configSchema.parse({
    baseUrl: "https://data.brisbane.qld.gov.au", dataset: "brisbane-city-council-events", where: "end_datetime >= now()", orderBy: "start_datetime asc",
    timezone: "Australia/Brisbane", citySlug: "brisbane-au", maxRecords: 4000,
    mapping: {
      id: "web_link", title: "subject", description: ["description"], start: "start_datetime", end: "end_datetime", geo: "geolocation",
      venueName: "venue", address: ["venueaddress"], url: "web_link", categories: ["primaryeventtype", "event_type"], free: "cost", freeValues: ["free"],
    },
  }),
};

/** Public OpenAgenda export on public.opendatasoft.com (all agendas, ~20k upcoming rows), one city per source. */
const OA_PUBLIC_MAPPING: OdsMapping = { ...OPENAGENDA_MAPPING, url: "canonicalurl" };
const OA_CITIES: [key: string, city: string, slug: string, label: string, tz?: string][] = [
  ["ods-openagenda-paris", "Paris", "paris-fr", "Paris"],
  ["ods-openagenda-marseille", "Marseille", "marseille-fr", "Marseille"],
  ["ods-openagenda-lyon", "Lyon", "lyon-fr", "Lyon"],
  ["ods-openagenda-lille", "Lille", "lille-fr", "Lille"],
  ["ods-openagenda-rennes", "Rennes", "rennes-fr", "Rennes"],
  ["ods-openagenda-strasbourg", "Strasbourg", "strasbourg-fr", "Strasbourg"],
  ["ods-openagenda-geneva", "Genève", "geneva-ch", "Geneva", "Europe/Zurich"],
];
for (const [key, city, slug, label, tz] of OA_CITIES) {
  ODS_PRESETS[key] = {
    name: `OpenAgenda public events – ${label} (Opendatasoft)`,
    license: "Licence Ouverte v1.0 (Etalab)",
    licenseUrl: "https://www.etalab.gouv.fr/wp-content/uploads/2014/05/Licence_Ouverte.pdf",
    attribution: "OpenAgenda – Événements publics (public.opendatasoft.com/explore/dataset/evenements-publics-openagenda), Licence Ouverte",
    config: configSchema.parse({
      baseUrl: "https://public.opendatasoft.com", dataset: "evenements-publics-openagenda",
      where: `location_city in ("${city}", "${city.toUpperCase()}") and lastdate_end >= now()`, orderBy: "firstdate_begin asc",
      timezone: tz ?? "Europe/Paris", citySlug: slug, maxRecords: 6000, mapping: OA_PUBLIC_MAPPING,
    }),
  };
}

// Everywhere else in the same export (smaller French cities, Switzerland, Belgium, overseas): placed by coordinates.
const ELSEWHERE = [...OA_CITIES.map(([, c]) => c), "Bordeaux", "Nantes", "Toulouse"].flatMap((c) => [`"${c}"`, `"${c.toUpperCase()}"`]).join(", ");
ODS_PRESETS["ods-openagenda-elsewhere"] = {
  ...ODS_PRESETS["ods-openagenda-paris"]!,
  name: "OpenAgenda public events – all other places (Opendatasoft)",
  config: configSchema.parse({
    baseUrl: "https://public.opendatasoft.com", dataset: "evenements-publics-openagenda",
    where: `not (location_city in (${ELSEWHERE})) and firstdate_begin >= now()`, orderBy: "firstdate_begin asc", maxRecords: 9900, citySlug: null, mapping: OA_PUBLIC_MAPPING,
  }),
};

export const opendatasoftEvents: Connector = {
  id: "opendatasoft-events",
  name: "Opendatasoft events dataset (generic)",
  entity: "EVENT",
  description: "Any Opendatasoft portal dataset of events, mapped field by field (French city agendas, OpenAgenda exports).",
  defaultConfig: ODS_PRESETS["ods-nantes"]!.config,
  configSchema,
  license: "",
  licenseUrl: "",
  attribution: "",
  commercialUse: "UNVERIFIED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const api = `${cfg.baseUrl}/api/explore/v2.1/catalog/datasets/${encodeURIComponent(cfg.dataset)}/records`;
    for (let offset = 0; offset < cfg.maxRecords; offset += 100) {
      const p = new URLSearchParams({ limit: "100", offset: String(offset) });
      if (cfg.where) p.set("where", cfg.where);
      if (cfg.orderBy) p.set("order_by", cfg.orderBy);
      const data = await fetchJson<{ results?: unknown }>(`${api}?${p}`, { minIntervalMs: 500, signal: ctx.signal, label: `Opendatasoft ${cfg.dataset}` });
      const rows = requireArray(data.results, "results");
      if (rows.length) yield rows;
      if (rows.length < 100) break;
    }
  },
  normalize(raw, ctx) {
    const cfg = ctx.config as OdsConfig; // already validated by the pipeline
    return normalizeOdsRecord(raw as Record<string, unknown>, { ...cfg, citySlug: ctx.city?.slug ?? cfg.citySlug });
  },
};
