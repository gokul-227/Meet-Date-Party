// Generic open event feed connector for RSS 2.0 / Atom (with event date elements) and plain JSON lists.
// iCalendar feeds use the existing "ical" connector. Each feed is its own DataSource with the publisher's licence
// recorded in the source row AND in config (license, licenseUrl, attribution). Only feeds whose licence clearly
// allows reuse are configured (see OPEN_FEED_PRESETS); items without an event date are skipped, never guessed.
import { z } from "zod";
import { EVENT_CATEGORY_SLUGS } from "@/lib/discovery/taxonomy";
import { politeFetch } from "../http";
import { contentHash } from "../hash";
import { classifyEvent } from "../classify";
import { cleanRichText, cleanText, decodeEntities, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";

const MAX_BYTES = 5 * 1024 * 1024;

/** Field spec: dotted path, alternatives separated by "|" (first non-empty wins). */
const fieldSpec = z.string().max(200).regex(/^[\w.:|-]*$/);
const configSchema = z.object({
  url: z.string().url().max(2000).refine((u) => /^https?:\/\//i.test(u), "http(s) URL required"),
  format: z.enum(["rss", "json"]),
  citySlug: z.string().min(1).max(120),
  /** "auto" = rule-based classifier on title/categories. */
  category: z.enum(["auto", ...EVENT_CATEGORY_SLUGS]).default("auto"),
  license: z.string().min(1).max(200),
  licenseUrl: z.string().max(500).default(""),
  attribution: z.string().max(300).default(""),
  horizonDays: z.number().int().min(1).max(730).default(365),
  /** Fixed tags added to every item (e.g. "christmas-market"). */
  tags: z.array(z.string().max(60)).max(10).default([]),
  /** JSON only: path to the item array and field mapping. */
  itemsPath: fieldSpec.default(""),
  fields: z
    .object({
      id: fieldSpec.default("id|uid|guid"),
      title: fieldSpec.default("title|name"),
      start: fieldSpec.default("start|startDate|start_date|dtstart"),
      end: fieldSpec.default("end|endDate|end_date|dtend"),
      description: fieldSpec.default("description|summary"),
      venue: fieldSpec.default("venue|location"),
      address: fieldSpec.default("address"),
      postcode: fieldSpec.default(""),
      url: fieldSpec.default("url|link|www"),
      lat: fieldSpec.default("lat|latitude"),
      lng: fieldSpec.default("lng|lon|longitude"),
      categories: fieldSpec.default("categories|category|tags"),
    })
    .prefault({}),
  /** iso = ISO 8601; dmy = DD.MM.YYYY (German open data). Date-only values are all-day in the city timezone. */
  dateFormat: z.enum(["iso", "dmy"]).default("iso"),
});
export type OpenFeedConfig = z.infer<typeof configSchema>;

/** A flat, format-independent item produced by the parsers below. */
export type FeedItem = {
  id: string; title: string; start: string; end: string; description: string; venue: string; address: string;
  url: string; lat: string; lng: string; categories: string[];
};

export function getPath(obj: unknown, spec: string): unknown {
  for (const alt of spec.split("|").filter(Boolean)) {
    let cur: unknown = obj;
    for (const k of alt.split(".")) cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[k] : undefined;
    if (cur !== undefined && cur !== null && cur !== "") return cur;
  }
  return undefined;
}
const asStr = (v: unknown) => (v === undefined || v === null ? "" : typeof v === "object" ? "" : String(v));

export function jsonItems(doc: unknown, cfg: Pick<OpenFeedConfig, "itemsPath" | "fields">): FeedItem[] {
  const list = cfg.itemsPath ? getPath(doc, cfg.itemsPath) : doc;
  if (!Array.isArray(list)) throw new SourceFetchError("Unexpected payload shape (items is not a list).");
  const f = cfg.fields;
  return list.map((r) => {
    const cats = getPath(r, f.categories);
    const street = asStr(getPath(r, f.address)), pc = f.postcode ? asStr(getPath(r, f.postcode)) : "";
    return {
      id: asStr(getPath(r, f.id)),
      title: asStr(getPath(r, f.title)),
      start: asStr(getPath(r, f.start)),
      end: asStr(getPath(r, f.end)),
      description: asStr(getPath(r, f.description)),
      venue: asStr(getPath(r, f.venue)),
      address: [street, pc].filter(Boolean).join(", "),
      url: asStr(getPath(r, f.url)),
      lat: asStr(getPath(r, f.lat)),
      lng: asStr(getPath(r, f.lng)),
      categories: Array.isArray(cats) ? cats.map(asStr).filter(Boolean) : asStr(cats) ? asStr(cats).split(/[,;]/) : [],
    };
  });
}

const unCdata = (s: string) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
function tag(block: string, names: string[]): string {
  for (const n of names) {
    const re = new RegExp(`<${n.replace(":", "\\:")}(?:\\s[^>]*)?>([\\s\\S]*?)</${n.replace(":", "\\:")}>`, "i");
    const m = re.exec(block);
    if (m) return decodeEntities(unCdata(m[1]!)).trim();
  }
  return "";
}
function allTags(block: string, name: string): string[] {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "gi");
  return [...block.matchAll(re)].map((m) => decodeEntities(unCdata(m[1]!)).trim()).filter(Boolean);
}

/**
 * RSS 2.0 / Atom items. Event dates come from event-specific elements only (RSS "ev:" module, xCal, schema-ish
 * startDate); pubDate/updated are publication dates and are never used as the event start.
 */
export function rssItems(xml: string): FeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]!);
  return blocks.map((b) => {
    const atomLink = /<link[^>]*href="([^"]+)"/i.exec(b)?.[1] ?? "";
    const geo = tag(b, ["georss:point"]).split(/\s+/);
    return {
      id: tag(b, ["guid", "id"]),
      title: tag(b, ["title"]),
      start: tag(b, ["ev:startdate", "xcal:dtstart", "startDate", "event:start", "dtstart"]),
      end: tag(b, ["ev:enddate", "xcal:dtend", "endDate", "event:end", "dtend"]),
      description: tag(b, ["description", "summary", "content", "content:encoded"]),
      venue: tag(b, ["ev:location", "xcal:location", "location"]),
      address: "",
      url: tag(b, ["link"]) || atomLink,
      lat: tag(b, ["geo:lat"]) || (geo.length === 2 ? geo[0]! : ""),
      lng: tag(b, ["geo:long", "geo:lon"]) || (geo.length === 2 ? geo[1]! : ""),
      categories: [...allTags(b, "category"), ...tag(b, ["ev:type"]).split(/[,;]/).filter(Boolean)],
    };
  });
}

/** Wall-clock time in a timezone → UTC Date (two-pass offset correction, DST-safe for whole days). */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = (t: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!) - t;
  };
  let t = guess - offset(guess);
  t = guess - offset(t);
  return new Date(t);
}

/** Parses a feed date. Returns the instant plus whether it was date-only (all-day). */
export function parseFeedDate(v: string, fmt: "iso" | "dmy", tz: string, endOfDay = false): { date: Date; allDay: boolean } | null {
  const s = v.trim();
  if (!s) return null;
  const dmy = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,]+(\d{1,2})[:.](\d{2}))?$/.exec(s);
  if (fmt === "dmy" || dmy) {
    if (!dmy) return null;
    const [, d, mo, y, h, mi] = dmy;
    if (h) return { date: zonedToUtc(+y!, +mo!, +d!, +h, +mi!, tz), allDay: false };
    const base = zonedToUtc(+y!, +mo!, +d!, endOfDay ? 23 : 0, endOfDay ? 59 : 0, tz);
    return { date: base, allDay: true };
  }
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dateOnly) return { date: zonedToUtc(+dateOnly[1]!, +dateOnly[2]!, +dateOnly[3]!, endOfDay ? 23 : 0, endOfDay ? 59 : 0, tz), allDay: true };
  const local = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(s); // no offset: city-local
  if (local) return { date: zonedToUtc(+local[1]!, +local[2]!, +local[3]!, +local[4]!, +local[5]!, tz), allDay: false };
  if (!/^\d{4}-\d{2}-\d{2}T/.test(s) && !/\d{1,2} \w{3} \d{4}/.test(s)) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? { date: new Date(t), allDay: false } : null;
}

export function normalizeFeedItem(it: FeedItem, cfg: Pick<OpenFeedConfig, "dateFormat" | "category" | "horizonDays" | "tags" | "citySlug">, tz: string, now = new Date()): NormalizedEvent | null {
  const title = cleanText(it.title, 300);
  const start = parseFeedDate(it.start, cfg.dateFormat, tz);
  if (!title || !start) return null;
  const endP = parseFeedDate(it.end, cfg.dateFormat, tz, true);
  // An end more than 120 days after the start is treated as a data-entry typo (e.g. wrong year) and dropped.
  const end = endP && endP.date > start.date && endP.date.getTime() - start.date.getTime() < 120 * 86_400_000 ? endP.date : start.allDay ? parseFeedDate(it.start, cfg.dateFormat, tz, true)!.date : null;
  if ((end ?? start.date).getTime() < now.getTime() - 86_400_000) return null;
  if (start.date.getTime() > now.getTime() + cfg.horizonDays * 86_400_000) return null;
  const description = cleanRichText(it.description, 8000);
  const cls = classifyEvent({ title, categories: [...it.categories, ...cfg.tags], description });
  const lat = Number(it.lat), lng = Number(it.lng);
  const hasPt = it.lat !== "" && it.lng !== "" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const id = cleanText(it.id, 180) || `h:${contentHash([title, it.start]).slice(0, 24)}`;
  return {
    kind: "EVENT",
    externalId: id,
    title,
    description,
    category: cfg.category === "auto" ? cls.category : cfg.category,
    genres: [],
    tags: [...new Set([...cfg.tags, ...cls.tags, ...it.categories.map((c) => cleanText(c, 60).toLowerCase()).filter(Boolean), ...(start.allDay ? ["all-day"] : [])])].slice(0, 30),
    startsAt: start.date,
    endsAt: end,
    venueName: cleanText(it.venue || it.address.split(",")[0], 300),
    address: cleanText(it.address || it.venue, 400),
    lat: hasPt ? lat : null,
    lng: hasPt ? lng : null,
    priceMinCents: null,
    priceMaxCents: null,
    isFree: false,
    ticketUrl: "",
    externalUrl: httpOrEmpty(it.url),
    imageUrl: "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug: cfg.citySlug,
  };
}

/**
 * Configured feeds. Each entry documents the licence as published by the data owner. Only add a feed after
 * reading its licence; feeds with unclear terms stay out (see the import report).
 */
export const OPEN_FEED_PRESETS: Record<string, { name: string; config: Partial<OpenFeedConfig> & Pick<OpenFeedConfig, "url" | "format" | "citySlug" | "license">; licenseUrl: string; attribution: string }> = {
  // daten.berlin.de register: license_id "cc-by" (Creative Commons Attribution), publisher Senatsverwaltung
  // für Wirtschaft, Energie und Betriebe (SenWEB), via berlin.de simple_search. robots.txt allows /sen/.
  "feed-berlin-volksfeste": {
    name: "Berlin street and folk festivals (berlin.de open data)",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/de/",
    attribution: "Datenquelle: Senatsverwaltung für Wirtschaft, Energie und Betriebe Berlin (berlin.de), CC BY 3.0 DE",
    config: {
      url: "https://www.berlin.de/sen/web/service/maerkte-feste/strassen-volksfeste/index.php/index/all.json?q=",
      format: "json", citySlug: "berlin-de", license: "CC BY 3.0 DE", itemsPath: "index", dateFormat: "dmy", tags: ["street-festival"],
      fields: { id: "id", title: "bezeichnung|name", start: "von", end: "bis", description: "bemerkungen", venue: "strasse", address: "strasse", postcode: "plz", url: "www", lat: "", lng: "", categories: "" },
    },
  },
  "feed-berlin-weihnachtsmaerkte": {
    name: "Berlin Christmas markets (berlin.de open data)",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/de/",
    attribution: "Datenquelle: Senatsverwaltung für Wirtschaft, Energie und Betriebe Berlin (berlin.de), CC BY 3.0 DE",
    config: {
      url: "https://www.berlin.de/sen/web/service/maerkte-feste/weihnachtsmaerkte/index.php/index/all.json?q=",
      format: "json", citySlug: "berlin-de", license: "CC BY 3.0 DE", itemsPath: "index", dateFormat: "dmy", tags: ["christmas-market"],
      fields: { id: "id", title: "name|bezeichnung", start: "von", end: "bis", description: "bemerkungen", venue: "name", address: "strasse", postcode: "plz_ort", url: "www", lat: "", lng: "", categories: "" },
    },
  },
};

export const openFeed: Connector = {
  id: "open-feed",
  name: "Open event feed (RSS / Atom / JSON)",
  entity: "EVENT",
  description: "Public RSS/Atom (with event-date elements) or JSON event lists whose publisher allows reuse. One DataSource per feed.",
  defaultConfig: { category: "auto", horizonDays: 365, tags: [], itemsPath: "", fields: {}, dateFormat: "iso" },
  configSchema,
  license: "Per publisher",
  licenseUrl: "",
  attribution: "",
  commercialUse: "UNVERIFIED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const res = await politeFetch(cfg.url, {
      headers: { Accept: cfg.format === "json" ? "application/json" : "application/rss+xml, application/atom+xml, application/xml;q=0.9" },
      minIntervalMs: 2000,
      signal: ctx.signal,
      label: "Open feed",
    });
    if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new SourceFetchError("Feed larger than 5 MB.");
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new SourceFetchError("Feed larger than 5 MB.");
    let items: FeedItem[];
    if (cfg.format === "json") {
      let doc: unknown;
      try {
        doc = JSON.parse(text);
      } catch {
        throw new SourceFetchError("Open feed: malformed JSON");
      }
      items = jsonItems(doc, cfg);
    } else {
      if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(text)) throw new SourceFetchError("Response is not an RSS/Atom document.");
      items = rssItems(text);
    }
    for (let i = 0; i < items.length; i += 200) yield items.slice(i, i + 200);
  },
  normalize(raw, ctx) {
    const cfg = configSchema.parse(ctx.config);
    return normalizeFeedItem(raw as FeedItem, cfg, ctx.city?.timezone ?? "UTC");
  },
};
