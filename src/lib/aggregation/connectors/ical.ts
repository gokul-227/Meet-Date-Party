// Generic iCalendar (RFC 5545) feed connector for organizers, venues and municipal feeds. Each feed is its own
// DataSource (key ical:<slug>) and must record the publisher's licence and attribution before it is enabled.
import { z } from "zod";
import { EVENT_CATEGORY_SLUGS } from "@/lib/discovery/taxonomy";
import { politeFetch } from "../http";
import { contentHash } from "../hash";
import { cleanText, cleanRichText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";
import { parseIcal, type IcalEvent } from "./ical-parser";

const MAX_BYTES = 5 * 1024 * 1024;

const configSchema = z.object({
  url: z.string().url().max(2000).refine((u) => /^https?:\/\//i.test(u), "http(s) URL required"),
  citySlug: z.string().min(1).max(120),
  category: z.enum(EVENT_CATEGORY_SLUGS).default("other"),
  license: z.string().max(200).default(""),
  attribution: z.string().max(300).default(""),
  horizonDays: z.number().int().min(1).max(730).default(365),
});

export function icalToNormalized(ev: IcalEvent, opts: { citySlug: string; category: NormalizedEvent["category"]; now?: Date; horizonDays?: number }): NormalizedEvent | null {
  const now = opts.now ?? new Date();
  if (!ev.summary || ev.status === "CANCELLED") return null;
  const lastMoment = ev.end ?? ev.start;
  // RRULE events are kept (with their rule as text) even when the first occurrence is past.
  if (!ev.rrule && lastMoment.getTime() < now.getTime() - 86_400_000) return null;
  if (ev.start.getTime() > now.getTime() + (opts.horizonDays ?? 365) * 86_400_000) return null;
  const externalId = (ev.uid ? ev.uid + (ev.recurrenceId ? `#${ev.recurrenceId}` : "") : `nouid:${contentHash([ev.summary, ev.start]).slice(0, 24)}`).slice(0, 200);
  const url = httpOrEmpty(ev.url);
  return {
    kind: "EVENT",
    externalId,
    title: cleanText(ev.summary, 300),
    description: cleanRichText(ev.description, 8000),
    category: opts.category,
    genres: [],
    tags: [...ev.categories.map((c) => cleanText(c, 60)), ...(ev.allDay ? ["all-day"] : [])].slice(0, 30),
    startsAt: ev.start,
    endsAt: ev.end && ev.end > ev.start ? ev.end : null,
    timezone: ev.tzid !== "UTC" ? ev.tzid : undefined,
    venueName: cleanText(ev.location.split(",")[0], 300),
    address: cleanText(ev.location, 400),
    lat: ev.geo?.lat ?? null,
    lng: ev.geo?.lng ?? null,
    priceMinCents: null,
    priceMaxCents: null,
    isFree: false,
    ticketUrl: "",
    externalUrl: url,
    imageUrl: "",
    recurrence: ev.rrule.slice(0, 1000),
    isAdult: false,
    citySlug: opts.citySlug,
  };
}

export const icalFeed: Connector = {
  id: "ical",
  name: "iCalendar feed (RFC 5545)",
  entity: "EVENT",
  description: "Any public .ics feed whose publisher allows reuse. One DataSource per feed.",
  defaultConfig: { url: "", citySlug: "", category: "other", license: "", attribution: "", horizonDays: 365 },
  configSchema,
  license: "Per publisher",
  licenseUrl: "",
  attribution: "",
  commercialUse: "UNVERIFIED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const res = await politeFetch(cfg.url, { headers: { Accept: "text/calendar, text/plain;q=0.8" }, signal: ctx.signal, label: "iCal feed" });
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) throw new SourceFetchError("iCal feed larger than 5 MB.");
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new SourceFetchError("iCal feed larger than 5 MB.");
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new SourceFetchError("Response is not an iCalendar document.");
    const { events, errors } = parseIcal(text, ctx.city?.timezone ?? "UTC");
    if (errors.length) ctx.log("warn", "iCal parse warnings", { count: errors.length, sample: errors.slice(0, 5) });
    for (let i = 0; i < events.length; i += 200) yield events.slice(i, i + 200);
  },
  normalize(raw, ctx) {
    const cfg = configSchema.parse(ctx.config);
    return icalToNormalized(raw as IcalEvent, { citySlug: ctx.city?.slug ?? cfg.citySlug, category: cfg.category, horizonDays: cfg.horizonDays });
  },
};
