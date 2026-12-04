// SerpApi Google Events (https://serpapi.com/google-events-api): engine=google_events, q="events in <City>",
// paged with start=0,10,20... The free SerpApi plan is 250 searches per MONTH, so every run has a hard per-run
// budget (maxSearches) and a monthly cap tracked on the DataSource row (config._usage = { month, searches }).
// Licence: Google/SerpApi terms not reviewed → commercialUse UNVERIFIED. Only factual fields are stored (no Google
// ratings/reviews); thumbnails are not stored unless includeImages is set (default off, image policy).
import { z } from "zod";
import { db } from "@/lib/db";
import { classifyEvent } from "../classify";
import { contentHash } from "../hash";
import { fetchJson, requireArray } from "../http";
import { cleanText, httpOrEmpty } from "../text";
import { SourceDisabledError, type Connector, type ConnectorContext, type NormalizedEvent } from "../types";
import { validZone, zonedToUtc } from "./ical-parser";

export const SERPAPI_URL = "https://serpapi.com/search.json";
export const MONTHLY_CAP_DEFAULT = 230;

export type GeEvent = {
  title?: string;
  date?: { start_date?: string; when?: string } | null;
  address?: string[] | null;
  link?: string;
  description?: string;
  ticket_info?: { source?: string; link?: string; link_type?: string }[] | null;
  venue?: { name?: string; link?: string } | null;
  thumbnail?: string;
  image?: string;
};

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** "Dec 7" (+ optional "Sun, Dec 7, 8 – 10 PM") → month/day/year/hour/minute. Year: the next occurrence, allowing 30 days in the past. */
export function parseGeDate(startDate: string | undefined, when: string | undefined, now: Date): { y: number; m: number; d: number; h: number; mi: number; hasTime: boolean } | null {
  const src = `${startDate ?? ""} ${when ?? ""}`;
  const md = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(startDate ?? "") ?? /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(src);
  if (!md) return null;
  const m = MONTHS[md[1]!.toLowerCase()]!, d = +md[2]!;
  if (d < 1 || d > 31) return null;
  const explicitYear = /\b(20\d\d)\b/.exec(when ?? "");
  let y = explicitYear ? +explicitYear[1]! : now.getUTCFullYear();
  if (!explicitYear && Date.UTC(y, m - 1, d) < now.getTime() - 30 * 86400_000) y += 1;
  // First time in "when": "8 – 10 PM", "8:30 PM", "20:00". A meridiem applying to a range sits after the range end.
  let h = 0, mi = 0, hasTime = false;
  const w = (when ?? "").replace(/^[^,]*,\s*[a-z]+\.?\s+\d{1,2}(,\s*20\d\d)?/i, "");
  const t = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*[–-]\s*(?:[a-z]{3},?\s*[a-z]{3}\s*\d{1,2},?\s*)?\d{1,2}(?::\d{2})?\s*(am|pm))?/i.exec(w);
  if (t && (t[2] || t[3] || t[4])) {
    h = +t[1]!; mi = t[2] ? +t[2] : 0;
    const mer = (t[3] ?? t[4] ?? "").toLowerCase();
    if (mer === "pm" && h < 12) h += 12;
    if (mer === "am" && h === 12) h = 0;
    if (h < 24 && mi < 60) hasTime = true; else { h = 0; mi = 0; }
  }
  return { y, m, d, h, mi, hasTime };
}

export function normalizeGeEvent(e: GeEvent, opts: { citySlug?: string; timezone?: string; includeImages?: boolean; now?: Date }): NormalizedEvent | null {
  const title = cleanText(e.title, 300);
  if (!title) return null;
  const p = parseGeDate(e.date?.start_date, e.date?.when, opts.now ?? new Date());
  if (!p) return null;
  const tz = opts.timezone && validZone(opts.timezone) ? opts.timezone : "UTC";
  const startsAt = zonedToUtc(p.y, p.m, p.d, p.h, p.mi, 0, tz);
  if (Number.isNaN(startsAt.getTime())) return null;
  const ticket = (e.ticket_info ?? []).find((t) => t.link_type === "tickets" && httpOrEmpty(t.link)) ?? (e.ticket_info ?? []).find((t) => httpOrEmpty(t.link));
  const link = httpOrEmpty(e.link) || httpOrEmpty(ticket?.link);
  const addr = (e.address ?? []).map((s) => cleanText(s, 200)).filter(Boolean);
  const venueName = cleanText(e.venue?.name, 300) || (addr[0] ? addr[0].split(",")[0]!.trim() : "");
  const description = cleanText(e.description, 8000);
  const cls = classifyEvent({ title, description, categories: [] });
  const dateKey = `${p.y}-${p.m}-${p.d}`;
  return {
    kind: "EVENT",
    // Dedup key: link + title + date (Google Events has no stable id).
    externalId: `ge:${contentHash(`${link}|${title.toLowerCase()}|${dateKey}`).slice(0, 32)}`,
    title,
    description,
    category: cls.category,
    genres: [],
    tags: p.hasTime ? cls.tags : [...cls.tags, "time-tbc"].slice(0, 30),
    startsAt,
    endsAt: null,
    timezone: tz,
    venueName,
    address: cleanText(addr.join(", "), 400),
    lat: null,
    lng: null,
    priceMinCents: null,
    priceMaxCents: null,
    isFree: false,
    ticketUrl: httpOrEmpty(ticket?.link) || link,
    externalUrl: link,
    imageUrl: opts.includeImages ? httpOrEmpty(e.thumbnail) : "",
    recurrence: "",
    isAdult: cls.isAdult,
    citySlug: opts.citySlug,
  };
}

const configSchema = z.object({
  citySlug: z.string().min(1).max(120).default("berlin-de"),
  /** Hard per-run budget of SerpApi searches (each page = 1 search). */
  maxSearches: z.number().int().min(1).max(10).default(3),
  /** Total searches allowed per calendar month (UTC) across all runs of this source. */
  monthlyCap: z.number().int().min(1).max(250).default(MONTHLY_CAP_DEFAULT),
  query: z.string().max(200).optional(),
  includeImages: z.boolean().default(false),
}).passthrough();

const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
type Usage = { month: string; searches: number };

async function readUsage(sourceKey: string): Promise<Usage> {
  const row = await db.dataSource.findUnique({ where: { key: sourceKey }, select: { config: true } });
  const u = ((row?.config ?? {}) as Record<string, unknown>)._usage as Usage | undefined;
  return u && u.month === monthKey() ? u : { month: monthKey(), searches: 0 };
}

async function addUsage(sourceKey: string, n: number): Promise<number> {
  const row = await db.dataSource.findUnique({ where: { key: sourceKey }, select: { config: true } });
  if (!row) return 0;
  const cfg = (row.config ?? {}) as Record<string, unknown>;
  const prev = cfg._usage as Usage | undefined;
  const searches = (prev && prev.month === monthKey() ? prev.searches : 0) + n;
  await db.dataSource.update({ where: { key: sourceKey }, data: { config: { ...cfg, _usage: { month: monthKey(), searches } } as object } });
  return searches;
}

export const serpapiGoogleEvents: Connector = {
  id: "serpapi-google-events",
  name: "Google Events via SerpApi (needs key)",
  entity: "EVENT",
  description: "Google Events search results for one city per run. Free SerpApi plan = 250 searches/month; capped per run and per month.",
  defaultConfig: { citySlug: "berlin-de", maxSearches: 3, monthlyCap: MONTHLY_CAP_DEFAULT, includeImages: false },
  configSchema,
  license: "SerpApi Terms / Google Terms of Service (not reviewed)",
  licenseUrl: "https://serpapi.com/legal",
  attribution: "Event listings via Google Events (SerpApi)",
  commercialUse: "UNVERIFIED",
  needsApiKey: true,
  cityConfigKey: "citySlug",
  async beforeRun(ctx: ConnectorContext) {
    const cfg = configSchema.parse(ctx.config);
    const u = await readUsage(ctx.sourceKey);
    if (u.searches >= cfg.monthlyCap) {
      ctx.log("warn", `SerpApi monthly cap reached (${u.searches}/${cfg.monthlyCap} searches in ${u.month}); skipping run.`);
      throw new SourceDisabledError(`SerpApi monthly cap reached (${u.searches}/${cfg.monthlyCap} in ${u.month}).`);
    }
  },
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.apiKey) throw new Error("SerpApi key missing.");
    if (!ctx.city) throw new Error(`City "${cfg.citySlug}" not found.`);
    const used = (await readUsage(ctx.sourceKey)).searches;
    const budget = Math.min(cfg.maxSearches, cfg.monthlyCap - used);
    if (budget <= 0) {
      ctx.log("warn", `SerpApi monthly cap reached (${used}/${cfg.monthlyCap}); no searches made.`);
      return;
    }
    const seen = new Set<string>();
    for (let i = 0; i < budget; i++) {
      const p = new URLSearchParams({ engine: "google_events", q: cfg.query ?? `events in ${ctx.city.name}`, hl: "en", start: String(i * 10), api_key: ctx.apiKey });
      let data: { events_results?: unknown; error?: string };
      try {
        data = await fetchJson(`${SERPAPI_URL}?${p}`, { minIntervalMs: 1000, retries: 1, signal: ctx.signal, label: "SerpApi google_events" });
      } finally {
        const total = await addUsage(ctx.sourceKey, 1);
        ctx.log("info", `SerpApi search ${i + 1}/${budget} for ${ctx.city.slug} (month total ${total}/${cfg.monthlyCap}).`);
      }
      if (data.error) {
        // "Google hasn't returned any results" is the normal end of paging.
        if (/no results|hasn't returned/i.test(data.error)) break;
        throw new Error(`SerpApi: ${cleanText(data.error, 200)}`);
      }
      const rows = data.events_results === undefined ? [] : requireArray(data.events_results, "events_results");
      const fresh = rows.filter((r) => {
        const e = r as GeEvent;
        const k = `${e.link ?? ""}|${e.title ?? ""}|${e.date?.start_date ?? ""}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (fresh.length) yield fresh;
      // SerpApi sometimes ignores start and repeats a page: stop rather than burn budget.
      if (rows.length < 10 || fresh.length === 0) {
        if (rows.length && !fresh.length) ctx.log("info", "SerpApi page repeated previous results; stopping paging.");
        break;
      }
    }
  },
  normalize(raw, ctx) {
    const cfg = configSchema.parse(ctx.config);
    return normalizeGeEvent(raw as GeEvent, { citySlug: ctx.city?.slug ?? cfg.citySlug, timezone: ctx.city?.timezone, includeImages: cfg.includeImages });
  },
};
