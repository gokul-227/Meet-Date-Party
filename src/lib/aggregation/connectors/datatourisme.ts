// DATAtourisme (France, national tourism open data), Licence Ouverte / Etalab 2.0. Needs a free account: create a
// "flux" (events/FMA, format JSON-LD, single file) on diffuseur.datatourisme.fr and store its API key on the source.
// The flux id goes in config. Seeded disabled until the owner creates the flux and key.
// Normalisation accepts the compacted JSON-LD shapes DATAtourisme emits ("rdfs:label": {"fr": [...]}, takesPlaceAt,
// isLocatedAt/schema:geo/schema:address). Only event objects (type includes EntertainmentAndEvent) are imported.
import { z } from "zod";
import { classifyEvent } from "../classify";
import { politeFetch } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";
import { parseLocalDateTime } from "./opendatasoft";

type J = Record<string, unknown>;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const first = (v: unknown): unknown => arr(v)[0];
const get = (o: unknown, ...keys: string[]): unknown => {
  if (!o || typeof o !== "object") return undefined;
  for (const k of keys) if ((o as J)[k] !== undefined) return (o as J)[k];
  return undefined;
};
/** Language map ({"fr": ["x"]} or {"@language","@value"} list or string) → string. */
export function langText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) {
    const fr = v.find((x) => get(x, "@language") === "fr") ?? v.find((x) => get(x, "@language") === "en") ?? v[0];
    return langText(get(fr, "@value") ?? fr);
  }
  if (typeof v === "object") {
    const o = v as J;
    if (o["@value"] !== undefined) return langText(o["@value"]);
    return langText(o.fr ?? o.en ?? Object.values(o)[0]);
  }
  return "";
}

export function normalizeDatatourisme(o: J, tz = "Europe/Paris", now = new Date()): NormalizedEvent | null {
  const types = arr(get(o, "@type", "type")).map(String);
  if (!types.some((t) => /EntertainmentAndEvent|Event/.test(t))) return null;
  const id = cleanText(get(o, "@id", "dc:identifier", "identifier"), 200);
  const title = cleanText(langText(get(o, "rdfs:label", "label")), 300);
  const period = first(get(o, "takesPlaceAt", ":takesPlaceAt"));
  const startDate = get(period, "startDate", ":startDate", "schema:startDate");
  const startTime = get(period, "startTime", ":startTime");
  const start = parseLocalDateTime(langText(startDate).slice(0, 10) || null, langText(startTime), tz);
  if (!id || !title || !start) return null;
  const end = parseLocalDateTime(langText(get(period, "endDate", ":endDate", "schema:endDate")).slice(0, 10) || null, langText(get(period, "endTime", ":endTime")) || "23:59", tz);
  if ((end ?? start) < now) return null; // past
  const place = first(get(o, "isLocatedAt", ":isLocatedAt"));
  const geo = first(get(place, "schema:geo", "geo"));
  const lat = Number(langText(get(geo, "schema:latitude", "latitude"))), lng = Number(langText(get(geo, "schema:longitude", "longitude")));
  const address = first(get(place, "schema:address", "address"));
  const street = arr(get(address, "schema:streetAddress", "streetAddress")).map(langText).join(" ");
  const locality = [langText(get(address, "schema:postalCode", "postalCode")), langText(get(address, "schema:addressLocality", "addressLocality"))].filter(Boolean).join(" ");
  const desc = first(get(o, "hasDescription", ":hasDescription"));
  const description = cleanRichText(langText(get(desc, "shortDescription", ":shortDescription", "dc:description")) || langText(get(o, "rdfs:comment", "comment")), 8000);
  const categories = types.filter((t) => !/^(schema:|urn:|PointOfInterest|EntertainmentAndEvent)/.test(t)).map((t) => t.replace(/^:/, "").replace(/([a-z])([A-Z])/g, "$1 $2"));
  const cls = classifyEvent({ title, categories, description });
  const contact = first(get(o, "hasContact", ":hasContact"));
  const homepage = httpOrEmpty(langText(first(get(contact, "foaf:homepage", "homepage"))));
  const validGeo = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  return {
    kind: "EVENT",
    externalId: id,
    title,
    description,
    category: cls.category,
    genres: [],
    tags: [...new Set([...cls.tags, ...categories.map((c) => c.toLowerCase().slice(0, 60))])].slice(0, 30),
    startsAt: start,
    endsAt: end && end > start ? end : null,
    timezone: tz,
    venueName: cleanText(langText(get(place, "schema:name", "rdfs:label")), 300),
    address: cleanText([street, locality].filter(Boolean).join(", "), 400),
    lat: validGeo ? lat : null,
    lng: validGeo ? lng : null,
    priceMinCents: null,
    priceMaxCents: null,
    currency: "EUR",
    isFree: false,
    ticketUrl: "",
    externalUrl: homepage,
    imageUrl: "",
    recurrence: "",
    isAdult: cls.isAdult,
  };
}

const configSchema = z.object({
  /** Flux identifier from diffuseur.datatourisme.fr (the API key is stored encrypted on the source). */
  fluxId: z.string().regex(/^[A-Za-z0-9-]+$/).max(100),
  maxRecords: z.number().int().min(100).max(200_000).default(20_000),
});

export const datatourisme: Connector = {
  id: "datatourisme",
  name: "DATAtourisme events flux (France, needs free key)",
  entity: "EVENT",
  description: "Events (FMA) from French tourist offices via a DATAtourisme JSON-LD flux. Free account + API key required.",
  defaultConfig: { fluxId: "set-me", maxRecords: 20_000 },
  configSchema,
  license: "Licence Ouverte / Etalab 2.0",
  licenseUrl: "https://www.etalab.gouv.fr/licence-ouverte-open-licence",
  attribution: "DATAtourisme (datatourisme.fr), Licence Ouverte Etalab 2.0",
  commercialUse: "ALLOWED",
  needsApiKey: true,
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.apiKey) throw new Error("DATAtourisme API key missing.");
    if (cfg.fluxId === "set-me") throw new Error("Set config.fluxId to your DATAtourisme flux id.");
    const res = await politeFetch(`https://diffuseur.datatourisme.fr/webservice/${encodeURIComponent(cfg.fluxId)}/${encodeURIComponent(ctx.apiKey)}`, {
      timeoutMs: 600_000, retries: 2, signal: ctx.signal, label: "DATAtourisme flux", headers: { Accept: "application/ld+json, application/json" },
    });
    let data: unknown;
    try {
      data = JSON.parse(await res.text());
    } catch {
      throw new SourceFetchError("DATAtourisme flux: not JSON (configure the flux as JSON-LD, single file, not zip).");
    }
    const rows = Array.isArray(data) ? data : arr(get(data, "@graph"));
    if (!rows.length) throw new SourceFetchError("Unexpected payload shape (no @graph).");
    const capped = rows.slice(0, cfg.maxRecords);
    for (let i = 0; i < capped.length; i += 500) yield capped.slice(i, i + 500);
  },
  normalize(raw) {
    return normalizeDatatourisme(raw as J);
  },
};
