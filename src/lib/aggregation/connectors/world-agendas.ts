// Official open event agendas outside Europe, key-free: Hong Kong (LCSD), Taiwan (Ministry of Culture),
// Toronto and Montréal. Terms checked on the publishers' pages 2027-01-01 (docs/data-sources/DATA_SOURCE_REGISTER.md).
// Images are never stored: event photos are third-party credited and not clearly covered by the licences.
import { z } from "zod";
import { parseCsv } from "@/lib/discovery/event-table";
import type { EventCategory } from "@/lib/discovery/taxonomy";
import { classifyEvent } from "../classify";
import { politeFetch, readCapped, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type ConnectorContext, type NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";

const DAY = 86_400_000;
/** More shows than this at one place is a run (exhibition, long season): one event from the first to the last day. */
export const MAX_SHOWS = 12;

type Show = { start: Date; end: Date | null };
/** One event to import. `key` stays the same across imports, so a running exhibition is updated and not added again. */
type Slot = { key: string; start: string; end: string | null };
/** Upcoming shows of one item at one place: single dates, or one running event when there are many. */
export function slots(shows: Show[], now = new Date()): Slot[] {
  const byStart = new Map<number, Show>();
  for (const s of shows) if (!Number.isNaN(+s.start)) byStart.set(+s.start, s);
  const list = [...byStart.values()].sort((a, b) => +a.start - +b.start);
  const over = (s: Show) => +(s.end && s.end > s.start ? s.end : s.start) < +now;
  const last = list[list.length - 1];
  if (!last || list.every(over)) return [];
  if (list.length > MAX_SHOWS) return [{ key: "run", start: list[0]!.start.toISOString(), end: (last.end ?? last.start).toISOString() }];
  return list.filter((s) => !over(s)).map((s) => ({ key: s.start.toISOString(), start: s.start.toISOString(), end: s.end?.toISOString() ?? null }));
}

/** Agenda texts sometimes carry a contact person's e-mail or phone number: those are not ours to republish. */
export const withoutContacts = (s: string) =>
  s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "").replace(/(?<![\d/])(?:\+\d{1,3}[\s-]?)?(?:\(0?\d{1,4}\)|0\d{1,3})[\s-]?\d{3,4}[\s-]?\d{3,4}(?!\d)/g, "");

type Draft = {
  externalId: string; title: string; description: string; categories: string[]; category?: EventCategory; start: Date; end: Date | null; timezone: string;
  venueName?: string; venueExternalId?: string; address?: string; lat?: number | null; lng?: number | null; isFree?: boolean; ticketUrl?: string; url?: string; citySlug?: string;
};
function toEvent(d: Draft): NormalizedEvent | null {
  const title = cleanText(d.title, 300);
  if (!d.externalId || !title || Number.isNaN(+d.start)) return null;
  const description = withoutContacts(cleanRichText(d.description, 8000)).replace(/ {2,}/g, " ").trim();
  const cls = classifyEvent({ title, categories: d.categories, description });
  const geo = Number.isFinite(d.lat ?? NaN) && Number.isFinite(d.lng ?? NaN) && !(d.lat === 0 && d.lng === 0);
  return {
    kind: "EVENT", externalId: d.externalId.slice(0, 200), title, description, category: d.category ?? cls.category, genres: [],
    tags: [...new Set([...cls.tags, ...d.categories.map((c) => cleanText(c, 60).toLowerCase())])].filter(Boolean).slice(0, 30),
    startsAt: d.start, endsAt: d.end && d.end > d.start ? d.end : null, timezone: d.timezone,
    venueName: cleanText(d.venueName, 300), ...(d.venueExternalId ? { venueExternalId: d.venueExternalId } : {}), address: cleanText(d.address, 400),
    lat: geo ? d.lat! : null, lng: geo ? d.lng! : null, priceMinCents: null, priceMaxCents: null, isFree: !!d.isFree,
    ticketUrl: httpOrEmpty(d.ticketUrl), externalUrl: httpOrEmpty(d.url), imageUrl: "", recurrence: "", isAdult: cls.isAdult, citySlug: d.citySlug,
  };
}
const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const text = async (ctx: ConnectorContext, url: string, label: string, mb = 16) =>
  readCapped(await politeFetch(url, { minIntervalMs: 1000, signal: ctx.signal, label }), mb * 1024 * 1024, label);
function* pages<T>(rows: T[]) {
  for (let i = 0; i < rows.length; i += 200) yield rows.slice(i, i + 200);
}

// ---------- Hong Kong ----------

const HK = "Asia/Hong_Kong";
/** Flat records of the LCSD feeds: <event id="1"><titlee><![CDATA[…]]></titlee>…</event>. */
export function flatXml(xml: string, tag: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  for (const m of xml.matchAll(new RegExp(`<${tag} id="([^"]+)">([\\s\\S]*?)</${tag}>`, "g"))) {
    const r: Record<string, string> = { id: m[1]! };
    for (const f of m[2]!.matchAll(/<(\w+)><!\[CDATA\[([\s\S]*?)\]\]><\/\1>/g)) r[f[1]!] = f[2]!.trim();
    out.push(r);
  }
  return out;
}

/**
 * Programme dates as printed: "16/01/2027(Sat) 19:30,", "14-17, 19-24/01/2027 20:00", "30/05, 11/07/2026 14:30",
 * "12/01/2027 - 31/01/2027 \n09:00-20:00". Lines in another form (weekly courses) are left out, never guessed.
 */
export function parseHkDates(raw: string): Show[] {
  const shows: Show[] = [];
  const src = raw.replace(/\([^)]*\)/g, " ").replace(/[–—]/g, "-").replace(/\s*-\s*/g, "-").replace(/\r/g, "");
  // A line holding only times belongs to the dates above it.
  const lines = src.replace(/\n\s*(?=\d{1,2}:\d{2})/g, " ").split(/\n|;/).map((l) => l.replace(/,\s*$/, "").trim()).filter(Boolean);
  for (const line of lines) {
    const at = line.search(/\d{1,2}:\d{2}/);
    const dates = (at < 0 ? line : line.slice(0, at)).replace(/[,\s]+$/, "").trim();
    const times = at < 0 ? [] : [...line.slice(at).matchAll(/(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?/g)];
    if (at >= 0 && !/^[\d:,\s&-]+$/.test(line.slice(at))) continue;
    const when = (y: number, mo: number, d: number, t?: RegExpMatchArray): Show => ({
      start: zonedToUtc(y, mo, d, t ? +t[1]! : 0, t ? +t[2]! : 0, 0, HK),
      end: t?.[3] ? zonedToUtc(y, mo, d, +t[3], +t[4]!, 0, HK) : null,
    });
    const range = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?-(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dates);
    if (range) {
      const [, d1, m1, y1, d2, m2, y2] = range;
      const first = when(+(y1 ?? y2!), +m1!, +d1!, times[0]), last = when(+y2!, +m2!, +d2!, times[0]);
      shows.push({ start: first.start, end: last.end ?? new Date(+last.start + (times[0] ? 0 : DAY - 60_000)) });
      continue;
    }
    // Right to left, so a day without its own month or year takes the one that follows it.
    let month = 0, year = 0, ok = true;
    const days: [number, number, number][] = [];
    for (const part of dates.split(",").map((p) => p.trim()).filter(Boolean).reverse()) {
      const m = /^(\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?(?:\/(\d{4}))?$/.exec(part);
      if (!m) { ok = false; break; }
      if (m[4]) year = +m[4];
      if (m[3]) month = +m[3];
      if (!year || !month || month > 12) { ok = false; break; }
      for (let d = +m[1]!; d <= +(m[2] ?? m[1]!) && d <= 31; d++) days.push([year, month, d]);
    }
    if (ok) for (const [y, mo, d] of days) for (const t of times.length ? times : [undefined]) shows.push(when(y, mo, d, t));
  }
  return shows;
}

export type HkRow = { event: Record<string, string>; venue?: Record<string, string>; show: Slot };
export function hkRows(events: Record<string, string>[], venues: Record<string, string>[], now = new Date()): HkRow[] {
  const byId = new Map(venues.map((v) => [v.id!, v]));
  return events.flatMap((event) =>
    slots(parseHkDates(event.predateE ?? ""), now).map((show) => ({ event, venue: byId.get(event.venueid ?? ""), show })),
  );
}
export function normalizeHk(r: HkRow, citySlug: string): NormalizedEvent | null {
  const e = r.event, price = cleanText(e.pricee, 200);
  return toEvent({
    externalId: `${e.id}:${r.show.key}`, title: e.titlee || e.titlec || "", description: [e.desce || e.descc, price && !/^free/i.test(price) ? `Price: ${price}` : ""].filter(Boolean).join("\n\n"),
    categories: [], start: new Date(r.show.start), end: r.show.end ? new Date(r.show.end) : null, timezone: HK,
    venueName: r.venue?.venuee || r.venue?.venuec, venueExternalId: e.venueid, lat: num(r.venue?.latitude), lng: num(r.venue?.longitude),
    isFree: /^free\b/i.test(price), ticketUrl: e.tagenturle, url: e.urle || e.urlc, citySlug,
  });
}

// ---------- Taiwan ----------

const TW = "Asia/Taipei";
/** Category codes of the open-data service (documented on cloud.culture.tw). */
const TW_CATEGORY: Record<string, EventCategory> = { "1": "concert", "2": "theatre", "3": "theatre", "4": "family", "5": "concert", "6": "art", "7": "community", "8": "film", "17": "concert", "19": "workshop" };
type TwShow = { time?: string; endTime?: string; location?: string; locationName?: string; price?: string; latitude?: string | null; longitude?: string | null };
type TwItem = { UID?: string; title?: string; category?: string; showInfo?: TwShow[]; descriptionFilterHtml?: string; webSales?: string; sourceWebPromote?: string };
export type TwRow = { item: Omit<TwItem, "showInfo">; place: TwShow; show: Slot };

const twTime = (v: string | undefined) => {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/.exec(v ?? "");
  return m ? zonedToUtc(+m[1]!, +m[2]!, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0), 0, TW) : null;
};
export function twRows(items: TwItem[], now = new Date()): TwRow[] {
  return items.flatMap(({ showInfo, ...item }) => {
    const places = new Map<string, { place: TwShow; shows: Show[] }>();
    for (const s of showInfo ?? []) {
      const start = twTime(s.time);
      if (!start) continue;
      const key = `${s.locationName}|${s.location}`;
      const at = places.get(key) ?? { place: s, shows: [] };
      at.shows.push({ start, end: twTime(s.endTime) });
      places.set(key, at);
    }
    return [...places.values()].flatMap(({ place, shows }) =>
      slots(shows, now).map((show) => ({ item, place, show })));
  });
}
export function normalizeTw(r: TwRow): NormalizedEvent | null {
  const lat = num(r.place.latitude), lng = num(r.place.longitude);
  if (!lat || !lng) return null; // the feed covers the whole country: without a position the city would be a guess
  const url = httpOrEmpty(r.item.sourceWebPromote);
  return toEvent({
    externalId: `${r.item.UID}:${cleanText(r.place.locationName, 60)}:${r.show.key}`, title: r.item.title ?? "", description: r.item.descriptionFilterHtml ?? "",
    categories: [], category: TW_CATEGORY[r.item.category ?? ""], start: new Date(r.show.start), end: r.show.end ? new Date(r.show.end) : null, timezone: TW,
    venueName: r.place.locationName, address: r.place.location, lat, lng, isFree: /^(免費|免费|free)/i.test(r.place.price ?? ""), ticketUrl: r.item.webSales, url,
  });
}

// ---------- Toronto ----------

const TO = "America/Toronto";
type ToDate = { date?: number; locations?: string[] };
type ToItem = {
  submission_id?: string; event_name?: string; event_description?: string; short_description?: string; event_category?: string[]; event_status?: string;
  event_dates?: ToDate[]; event_locations?: { location_name?: string; location_address?: string; location_gps?: string }[]; event_website?: string | null; ticket_website?: string | null; free_event?: string;
};
export type ToRow = { item: Omit<ToItem, "event_dates" | "event_locations">; place: { name: string; address: string; lat: number | null; lng: number | null }; show: Slot };

/** Objects of the "value" list of a large JSON body, one by one, so 270 MB never sits in memory. */
export async function* streamObjects(chunks: AsyncIterable<string>, maxChars = 4_000_000): AsyncGenerator<unknown> {
  let depth = 0, inString = false, escaped = false, started = false, buf = "";
  for await (const chunk of chunks) {
    let from = 0;
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk.charCodeAt(i);
      if (inString) {
        if (escaped) escaped = false;
        else if (c === 92) escaped = true;
        else if (c === 34) inString = false;
      } else if (c === 34) inString = true;
      else if (c === 91 && !started) started = true;
      else if (started && c === 123 && depth++ === 0) { from = i; buf = ""; }
      else if (started && c === 125 && --depth === 0) {
        try { yield JSON.parse(buf + chunk.slice(from, i + 1)); } catch { throw new SourceFetchError("Malformed JSON in the list."); }
        buf = ""; from = i + 1;
      }
    }
    if (depth > 0) buf += chunk.slice(from);
    if (buf.length > maxChars) throw new SourceFetchError("One record is too large.");
  }
  if (depth > 0) throw new SourceFetchError("The file ended in the middle of a record.");
}

export function torontoRows(item: ToItem, now = new Date()): ToRow[] {
  if (item.event_status && item.event_status !== "Approved") return [];
  const { event_dates, event_locations, ...rest } = item;
  const shows = (event_dates ?? []).filter((d) => d.date).map((d) => ({ start: new Date(d.date!), end: new Date(d.date! + DAY / 4) }));
  const loc = event_locations?.[0];
  let gps: { gps_lat?: number; gps_lng?: number } | undefined;
  try { gps = (JSON.parse(loc?.location_gps || "[]") as { gps_lat?: number; gps_lng?: number }[])[0]; } catch { /* no position */ }
  const place = { name: loc?.location_name ?? "", address: loc?.location_address ?? "", lat: num(gps?.gps_lat), lng: num(gps?.gps_lng) };
  // The list has no closing times: a date counts for six hours.
  return slots(shows, now).map((show) => ({ item: rest, place, show: show.key === "run" ? show : { ...show, end: null } }));
}
export const normalizeToronto = (r: ToRow, citySlug: string) =>
  toEvent({
    externalId: `${r.item.submission_id}:${r.show.key}`, title: r.item.event_name ?? "", description: r.item.event_description || r.item.short_description || "",
    categories: r.item.event_category ?? [], start: new Date(r.show.start), end: r.show.end ? new Date(r.show.end) : null, timezone: TO,
    venueName: r.place.name, address: r.place.address, lat: r.place.lat, lng: r.place.lng, isFree: r.item.free_event === "Yes",
    ticketUrl: r.item.ticket_website ?? "", url: r.item.event_website ?? "", citySlug,
  });

// ---------- Montréal ----------

export type MtlRow = Record<string, string>;
const mtlDay = (v: string | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? "");
  return m ? zonedToUtc(+m[1]!, +m[2]!, +m[3]!, 0, 0, 0, TO) : null;
};
export function normalizeMontreal(r: MtlRow, citySlug: string, now = new Date()): NormalizedEvent | null {
  const v = (k: string) => (r[k] && r[k] !== "nan" ? r[k] : "");
  const start = mtlDay(v("date_debut")), last = mtlDay(v("date_fin"));
  if (!start || v("type_evenement") === "Conseil et comité") return null; // council meetings are not outings
  const end = new Date(+(last ?? start) + DAY - 60_000);
  // A long span is a real run only for exhibitions; for the rest it is the season of a repeated activity.
  if (end < now || (+end - +start > 60 * DAY && v("type_evenement") !== "Exposition")) return null;
  return toEvent({
    externalId: `${v("url_fiche").split("/").pop()}:${v("date_debut")}`, title: v("titre"), description: v("description"), categories: [v("type_evenement")].filter(Boolean),
    start, end, timezone: TO, venueName: v("titre_adresse"), address: [v("adresse_principale"), v("code_postal")].filter(Boolean).join(", "),
    lat: num(v("lat")), lng: num(v("long")), isFree: v("cout") === "Gratuit", url: v("url_fiche"), citySlug,
  });
}
export function csvRows(csv: string): MtlRow[] {
  const [head, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ""));
  if (!head?.includes("date_debut") || !head.includes("titre")) throw new SourceFetchError("Montréal events: the columns changed.");
  return rows.filter((r) => r.length >= head.length - 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

// ---------- Connectors ----------

const city = (slug: string) => z.object({ citySlug: z.string().min(1).max(120).default(slug) });
const base = { entity: "EVENT" as const, commercialUse: "ALLOWED" as const, needsApiKey: false, cityConfigKey: "citySlug" };
const slugOf = (ctx: ConnectorContext) => ctx.city?.slug ?? String(ctx.config.citySlug);

export const hongKongEvents: Connector = {
  ...base, id: "hongkong-lcsd", name: "Hong Kong cultural programmes (LCSD open data)", configSchema: city("hong-kong-hk"), defaultConfig: { citySlug: "hong-kong-hk" },
  description: "Concerts, theatre, dance, exhibitions and film at Hong Kong's public venues, in English.",
  license: "DATA.GOV.HK Terms of Use", licenseUrl: "https://data.gov.hk/en/terms-and-conditions",
  attribution: "Leisure and Cultural Services Department, Government of the Hong Kong SAR (data.gov.hk)",
  async *fetch(ctx) {
    const root = "https://www.lcsd.gov.hk/datagovhk/event";
    const venues = flatXml(await text(ctx, `${root}/venues.xml`, "Hong Kong venues"), "venue");
    const events = flatXml(await text(ctx, `${root}/events.xml`, "Hong Kong events"), "event");
    if (!events.length) throw new SourceFetchError("Hong Kong events: no records in the feed.");
    yield* pages(hkRows(events, venues));
  },
  normalize: (raw, ctx) => normalizeHk(raw as HkRow, slugOf(ctx)),
};

export const taiwanEvents: Connector = {
  ...base, cityConfigKey: undefined, id: "taiwan-culture", name: "Taiwan arts and culture events (Ministry of Culture open data)", configSchema: z.object({}), defaultConfig: {},
  description: "Concerts, theatre, exhibitions and film across Taiwan; every event is placed by its coordinates.",
  license: "Open Government Data License v1.0 (Taiwan)", licenseUrl: "https://data.gov.tw/license",
  attribution: "Ministry of Culture, Taiwan (data.gov.tw), Open Government Data License v1.0",
  async *fetch(ctx) {
    const body = await text(ctx, "https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=all", "Taiwan events", 32);
    let list: unknown;
    try { list = JSON.parse(body); } catch { throw new SourceFetchError("Taiwan events: malformed JSON"); }
    yield* pages(twRows(requireArray(list, "events") as TwItem[]));
  },
  normalize: (raw) => normalizeTw(raw as TwRow),
};

export const torontoEvents: Connector = {
  ...base, id: "toronto-festivals", name: "Toronto festivals and events (City open data)", configSchema: city("toronto-ca"), defaultConfig: { citySlug: "toronto-ca" },
  description: "Festivals, live music, food, culture and community events in Toronto.",
  license: "Open Government Licence – Toronto", licenseUrl: "https://open.toronto.ca/open-data-license/",
  attribution: "Contains information licensed under the Open Government Licence – Toronto",
  async *fetch(ctx) {
    const url = "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/9201059e-43ed-4369-885e-0b867652feac/resource/8900fdb2-7f6c-4f50-8581-b463311ff05d/download/file.json";
    const res = await politeFetch(url, { signal: ctx.signal, label: "Toronto events" });
    if (!res.body) throw new SourceFetchError("Toronto events: empty answer");
    // The file repeats an event once per calendar day.
    const seen = new Set<string>();
    const now = new Date();
    let rows: ToRow[] = [];
    for await (const o of streamObjects(res.body.pipeThrough(new TextDecoderStream()) as unknown as AsyncIterable<string>)) {
      const item = o as ToItem;
      if (!item.submission_id || seen.has(item.submission_id)) continue;
      seen.add(item.submission_id);
      rows.push(...torontoRows(item, now));
      if (rows.length >= 200) { yield rows; rows = []; }
    }
    if (!seen.size) throw new SourceFetchError("Toronto events: no records in the file.");
    if (rows.length) yield rows;
  },
  normalize: (raw, ctx) => normalizeToronto(raw as ToRow, slugOf(ctx)),
};

export const montrealEvents: Connector = {
  ...base, id: "montreal-events", name: "Montréal public events (City open data)", configSchema: city("montreal-ca"), defaultConfig: { citySlug: "montreal-ca" },
  description: "Music, exhibitions, theatre, film, games and workshops organised by the City of Montréal.",
  license: "CC BY 4.0", licenseUrl: "https://donnees.montreal.ca/dataset/evenements-publics", attribution: "Ville de Montréal – Événements publics (donnees.montreal.ca), CC BY 4.0",
  async *fetch(ctx) {
    yield* pages(csvRows(await text(ctx, "https://donnees.montreal.ca/dataset/6a4cbf2c-c9b7-413a-86b1-e8f7081e2578/resource/6decf611-6f11-4f34-bb36-324d804c9bad/download/evenements.csv", "Montréal events")));
  },
  normalize: (raw, ctx) => normalizeMontreal(raw as MtlRow, slugOf(ctx)),
};
