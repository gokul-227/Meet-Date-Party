// Wikidata (CC0) over SPARQL, one city per run (centre + radius from the City table):
//   wikidata-venues: notable venues (concert halls, opera houses, theatres, music venues, nightclubs, cinemas,
//                    museums, galleries, arenas, stadiums) with coordinates. Upsert key: Q-id.
//   wikidata-events: festival / event items with a dated edition (P580 start or P585 point in time) inside the
//                    horizon. Recurring festivals without a dated future edition are skipped: no invented dates.
import { z } from "zod";
import { fetchJson, requireArray } from "../http";
import { classifyEvent } from "../classify";
import { cleanText, httpOrEmpty } from "../text";
import type { Connector, ConnectorContext, NormalizedEvent, NormalizedVenue, VenueCategoryValue } from "../types";

export const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";

/** Venue classes in priority order (first match wins when an item has several). */
export const WD_VENUE_CLASSES: { qid: string; category: VenueCategoryValue; tags: string[] }[] = [
  { qid: "Q1060829", category: "CONCERT_HALL", tags: ["concert-hall"] },
  { qid: "Q153562", category: "CONCERT_HALL", tags: ["opera-house"] },
  { qid: "Q8719053", category: "MUSIC_VENUE", tags: ["music-venue"] },
  { qid: "Q622425", category: "NIGHTCLUB", tags: ["nightclub"] },
  { qid: "Q24354", category: "EVENT_SPACE", tags: ["theatre"] },
  { qid: "Q41253", category: "EVENT_SPACE", tags: ["cinema"] },
  { qid: "Q641226", category: "EVENT_SPACE", tags: ["arena"] },
  { qid: "Q483110", category: "EVENT_SPACE", tags: ["stadium"] },
  { qid: "Q1007870", category: "EVENT_SPACE", tags: ["gallery", "art"] },
  { qid: "Q33506", category: "EVENT_SPACE", tags: ["museum"] },
];
/** Event classes: festival, music festival, film festival, recurring event, cultural event, fair, parade. */
export const WD_EVENT_CLASSES = ["Q132241", "Q868557", "Q220505", "Q15275719", "Q58687420", "Q57305", "Q429785"];

type Val = { value: string } | undefined;
export type WdBinding = {
  item?: Val; itemLabel?: Val; itemDescription?: Val; coord?: Val; cls?: Val; website?: Val; image?: Val;
  start?: Val; end?: Val; locLabel?: Val; clsLabel?: Val;
};

const qidOf = (v: Val) => {
  const q = v?.value.split("/").pop() ?? "";
  return /^Q\d+$/.test(q) ? q : "";
};
/** WKT "Point(lng lat)" → coordinates. */
export function parseWktPoint(v?: string): { lat: number; lng: number } | null {
  const m = /Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i.exec(v ?? "");
  if (!m) return null;
  const lng = Number(m[1]), lat = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
/** Commons Special:FilePath URLs are fine to hotlink; anything else is dropped. */
const commonsImage = (v?: string) => (v && /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//.test(v) ? v.replace(/^http:/, "https:") : "");

/** Groups rows (one per item × class) into one row per item, keeping the highest-priority class. */
export function groupVenueRows(rows: WdBinding[]): WdBinding[] {
  const rank = (b: WdBinding) => {
    const i = WD_VENUE_CLASSES.findIndex((c) => c.qid === qidOf(b.cls));
    return i < 0 ? 99 : i;
  };
  const best = new Map<string, WdBinding>();
  for (const r of rows) {
    const q = qidOf(r.item);
    if (!q) continue;
    const cur = best.get(q);
    if (!cur || rank(r) < rank(cur)) best.set(q, { ...r, website: r.website ?? cur?.website, image: r.image ?? cur?.image });
  }
  return [...best.values()];
}

export function normalizeWdVenue(b: WdBinding, citySlug?: string): NormalizedVenue | null {
  const qid = qidOf(b.item);
  const name = cleanText(b.itemLabel?.value, 200);
  const pt = parseWktPoint(b.coord?.value);
  const cls = WD_VENUE_CLASSES.find((c) => c.qid === qidOf(b.cls));
  if (!qid || !name || name === qid || !pt || !cls) return null;
  return {
    kind: "VENUE",
    externalId: qid,
    name,
    category: cls.category,
    tags: [...cls.tags, "wikidata"],
    description: cleanText(b.itemDescription?.value, 4000),
    address: "",
    lat: pt.lat,
    lng: pt.lng,
    website: httpOrEmpty(b.website?.value),
    phone: "",
    openingHours: "",
    adultOnly: false,
    citySlug,
    externalUrl: `https://www.wikidata.org/wiki/${qid}`,
  };
}

/** Wikidata dates: "2027-07-01T00:00:00Z"; precision below day is not exposed by the simple value, so treat as all-day. */
const wdDate = (v?: string) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function normalizeWdEvent(b: WdBinding, opts: { citySlug?: string; now?: Date; horizonDays?: number }): NormalizedEvent | null {
  const qid = qidOf(b.item);
  const title = cleanText(b.itemLabel?.value, 300);
  const start = wdDate(b.start?.value);
  if (!qid || !title || title === qid || !start) return null;
  const now = opts.now ?? new Date();
  const endRaw = wdDate(b.end?.value);
  const end = endRaw && endRaw > start ? new Date(endRaw.getTime() + 86_399_000) : null; // inclusive end day
  if ((end ?? start).getTime() < now.getTime() - 86_400_000) return null;
  if (start.getTime() > now.getTime() + (opts.horizonDays ?? 730) * 86_400_000) return null;
  const pt = parseWktPoint(b.coord?.value);
  const description = cleanText(b.itemDescription?.value, 8000);
  const c = classifyEvent({ title, categories: [b.clsLabel?.value ?? "festival"], description }, "cultural-festival");
  return {
    kind: "EVENT",
    externalId: qid,
    title,
    description,
    category: c.category,
    genres: [],
    tags: [...new Set([...c.tags, "all-day", "wikidata"])].slice(0, 30),
    startsAt: start,
    endsAt: end,
    venueName: cleanText(b.locLabel?.value, 300),
    address: "",
    lat: pt?.lat ?? null,
    lng: pt?.lng ?? null,
    priceMinCents: null,
    priceMaxCents: null,
    isFree: false,
    ticketUrl: "",
    externalUrl: httpOrEmpty(b.website?.value) || `https://www.wikidata.org/wiki/${qid}`,
    imageUrl: commonsImage(b.image?.value),
    recurrence: "",
    isAdult: c.isAdult,
    citySlug: opts.citySlug,
  };
}

const baseSchema = {
  citySlug: z.string().min(1).max(120),
  radiusKm: z.number().min(1).max(50).default(10),
  /** Label languages, in preference order (Wikidata label service). */
  languages: z.string().regex(/^[a-z,-]+$/).max(60).default("en,mul"),
  limit: z.number().int().min(1).max(20000).default(8000),
};
const venueSchema = z.object(baseSchema);
const eventSchema = z.object({ ...baseSchema, radiusKm: z.number().min(1).max(100).default(30), horizonDays: z.number().int().min(1).max(1095).default(730) });

export function wdVenueQuery(lat: number, lng: number, radiusKm: number, lang: string, limit: number) {
  const values = WD_VENUE_CLASSES.map((c) => `wd:${c.qid}`).join(" ");
  return `SELECT ?item ?itemLabel ?itemDescription ?coord ?cls ?website WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral ; wikibase:radius "${radiusKm}" . }
  VALUES ?cls { ${values} }
  ?item wdt:P31/wdt:P279? ?cls .
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }
  FILTER NOT EXISTS { ?item wdt:P5817 wd:Q56556915 }
  OPTIONAL { ?item wdt:P856 ?website }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}" . }
} LIMIT ${limit}`;
}

export function wdEventQuery(lat: number, lng: number, radiusKm: number, lang: string, limit: number, now: Date) {
  const values = WD_EVENT_CLASSES.map((q) => `wd:${q}`).join(" ");
  const from = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  return `SELECT ?item ?itemLabel ?itemDescription ?coord ?start ?end ?website ?image ?locLabel ?clsLabel WHERE {
  { SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral ; wikibase:radius "${radiusKm}" . } }
  UNION
  { SERVICE wikibase:around { ?loc wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral ; wikibase:radius "${radiusKm}" . } ?item wdt:P276 ?loc . }
  ?item wdt:P31 ?cls . ?cls wdt:P279* ?root . VALUES ?root { ${values} }
  { ?item wdt:P580 ?start } UNION { ?item wdt:P585 ?start }
  FILTER(?start >= "${from}T00:00:00Z"^^xsd:dateTime)
  OPTIONAL { ?item wdt:P582 ?end }
  OPTIONAL { ?item wdt:P856 ?website }
  OPTIONAL { ?item wdt:P18 ?image }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}" . }
} LIMIT ${limit}`;
}

async function sparql(query: string, ctx: ConnectorContext) {
  const data = await fetchJson<{ results?: { bindings?: unknown } }>(WIKIDATA_SPARQL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/sparql-results+json" },
    body: "query=" + encodeURIComponent(query),
    minIntervalMs: 65_000, // WDQS currently limits bulk clients to ~1 query/min; stay under it
    timeoutMs: 120_000,
    retries: 4,
    signal: ctx.signal,
    label: "Wikidata SPARQL",
  });
  return requireArray(data.results?.bindings, "bindings") as WdBinding[];
}

const common = {
  configSchema: venueSchema,
  license: "CC0 1.0",
  licenseUrl: "https://www.wikidata.org/wiki/Wikidata:Licensing",
  attribution: "Wikidata (CC0)",
  commercialUse: "ALLOWED" as const,
  needsApiKey: false,
  cityConfigKey: "citySlug",
};

export const wikidataVenues: Connector = {
  ...common,
  id: "wikidata-venues",
  name: "Wikidata notable venues (one city per run)",
  entity: "VENUE",
  description: "Concert halls, opera houses, theatres, music venues, nightclubs, cinemas, museums, galleries, arenas and stadiums with coordinates.",
  defaultConfig: { citySlug: "berlin-de", radiusKm: 10, languages: "en,mul", limit: 8000 },
  async *fetch(ctx) {
    const cfg = venueSchema.parse(ctx.config);
    if (!ctx.city) throw new Error(`City "${cfg.citySlug}" not found.`);
    const rows = groupVenueRows(await sparql(wdVenueQuery(ctx.city.lat, ctx.city.lng, cfg.radiusKm, cfg.languages, cfg.limit), ctx));
    for (let i = 0; i < rows.length; i += 500) yield rows.slice(i, i + 500);
  },
  normalize(raw, ctx) {
    return normalizeWdVenue(raw as WdBinding, ctx.city?.slug ?? (ctx.config.citySlug as string));
  },
};

export const wikidataEvents: Connector = {
  ...common,
  configSchema: eventSchema,
  id: "wikidata-events",
  name: "Wikidata festivals and events (one city per run)",
  entity: "EVENT",
  description: "Festival and event editions with a start date in the coming two years, located near the city.",
  defaultConfig: { citySlug: "berlin-de", radiusKm: 30, languages: "en,mul", limit: 8000, horizonDays: 730 },
  async *fetch(ctx) {
    const cfg = eventSchema.parse(ctx.config);
    if (!ctx.city) throw new Error(`City "${cfg.citySlug}" not found.`);
    const rows = await sparql(wdEventQuery(ctx.city.lat, ctx.city.lng, cfg.radiusKm, cfg.languages, cfg.limit, new Date()), ctx);
    const seen = new Set<string>();
    const uniq = rows.filter((r) => {
      const q = qidOf(r.item);
      if (!q || seen.has(q)) return false;
      seen.add(q);
      return true;
    });
    for (let i = 0; i < uniq.length; i += 500) yield uniq.slice(i, i + 500);
  },
  normalize(raw, ctx) {
    const cfg = eventSchema.parse(ctx.config);
    return normalizeWdEvent(raw as WdBinding, { citySlug: ctx.city?.slug ?? cfg.citySlug, horizonDays: cfg.horizonDays });
  },
};

/** Dated events anywhere in the world with a known place: one query per date property, no city needed. */
export function wdWorldQuery(dateProperty: "P580" | "P585", from: Date, days: number, lang: string) {
  const day = (d: Date) => `"${d.toISOString().slice(0, 10)}T00:00:00Z"^^xsd:dateTime`;
  // The date index is read first (optimizer off): in the planner's own order this query times out.
  return `SELECT ?item ?itemLabel ?itemDescription ?start ?end ?coord ?website ?locLabel ?clsLabel WHERE {
  hint:Query hint:optimizer "None".
  ?item wdt:${dateProperty} ?start. hint:Prior hint:rangeSafe true.
  FILTER(?start >= ${day(from)} && ?start < ${day(new Date(+from + days * 86_400_000))})
  ?item wdt:P276 ?loc. ?loc wdt:P625 ?coord.
  ?item wdt:P31 ?cls.
  OPTIONAL { ?item wdt:P582 ?end. }
  OPTIONAL { ?item wdt:P856 ?website. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}". }
} LIMIT 20000`;
}

/** Parts of an event, seasons, tours and broadcasts are not something one can go to on a date. */
const WD_NOT_AN_OUTING = /badminton event|season|discipline|pool play|television|episode|concert tour|sport competition at|sporting event at|election|proposed|events in a specific|at the .* games/i;

const WD_SPORT = /sport|tournament|championship|martial|wrestling|snooker|football|hockey|basketball|tennis|racing|grand prix|cycling|athletics|marathon|regatta/i;

/** One row per item that happens at one place; year-only dates (stored as 1 January) are left out. */
export function wdWorldRows(rows: WdBinding[]): WdBinding[] {
  const byItem = new Map<string, WdBinding[]>();
  for (const r of rows) {
    const q = qidOf(r.item);
    if (q) byItem.set(q, [...(byItem.get(q) ?? []), r]);
  }
  return [...byItem.values()].flatMap((list) => {
    const first = list[0]!;
    if (new Set(list.map((r) => r.coord?.value)).size > 1 || list.some((r) => WD_NOT_AN_OUTING.test(r.clsLabel?.value ?? ""))) return [];
    return /-01-01T/.test(first.start?.value ?? "-01-01T") ? [] : [first];
  });
}

const worldSchema = z.object({ languages: baseSchema.languages, horizonDays: z.number().int().min(1).max(1095).default(540) });
export const wikidataWorldEvents: Connector = {
  ...common,
  cityConfigKey: undefined,
  configSchema: worldSchema,
  id: "wikidata-world",
  name: "Wikidata events worldwide",
  entity: "EVENT",
  description: "Festivals, concerts, conferences, trade fairs, exhibitions and championships anywhere in the world with a date and a place.",
  defaultConfig: { languages: "en,mul", horizonDays: 540 },
  async *fetch(ctx) {
    const cfg = worldSchema.parse(ctx.config);
    const now = new Date();
    const rows = [...(await sparql(wdWorldQuery("P580", now, cfg.horizonDays, cfg.languages), ctx)), ...(await sparql(wdWorldQuery("P585", now, cfg.horizonDays, cfg.languages), ctx))];
    yield wdWorldRows(rows);
  },
  normalize(raw, ctx) {
    const b = raw as WdBinding;
    const e = normalizeWdEvent(b, { horizonDays: worldSchema.parse(ctx.config).horizonDays });
    // "Big West Conference men's basketball tournament" is sport, whatever the title's first keyword says.
    return e && WD_SPORT.test(`${b.clsLabel?.value} ${b.itemDescription?.value}`) ? { ...e, category: "sports" } : e;
  },
};
