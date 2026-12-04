// NYC Parks Events Listing (NYC Open Data / Socrata dataset fudw-fgrp). Verified live on 2026-12-04: the fields
// fit (event_id, title, date, start_time, end_time, location_description, description, cost_free, url) but the
// newest row is dated 2019-12-28, so an import of upcoming events returns nothing. Seeded disabled.
import { z } from "zod";
import { fetchJson, requireArray } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";

const API = "https://data.cityofnewyork.us/resource/fudw-fgrp.json";
type NycRow = { event_id?: string; title?: string; date?: string; start_time?: string; end_time?: string; location_description?: string; description?: string; cost_free?: string; url?: string };

function at(date: string, time: string | undefined) {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  const [h, mi] = (time ?? "00:00").split(":").map(Number);
  return zonedToUtc(y, m, d, h || 0, mi || 0, 0, "America/New_York");
}

export function normalizeNyc(r: NycRow, citySlug: string): NormalizedEvent | null {
  const title = cleanText(r.title, 300);
  if (!r.event_id || !title || !r.date) return null;
  const startsAt = at(r.date, r.start_time);
  const endsAt = r.end_time ? at(r.date, r.end_time) : null;
  return {
    kind: "EVENT", externalId: r.event_id, title, description: cleanRichText(r.description, 8000), category: "community", genres: [], tags: ["nyc-parks"],
    startsAt, endsAt: endsAt && endsAt > startsAt ? endsAt : null, timezone: "America/New_York",
    venueName: cleanText(r.location_description?.split(/[.,]/)[0], 300), address: cleanText(r.location_description, 400), lat: null, lng: null,
    priceMinCents: null, priceMaxCents: null, currency: "USD", isFree: r.cost_free === "1" || r.cost_free === "true",
    ticketUrl: "", externalUrl: httpOrEmpty(r.url), imageUrl: "", recurrence: "", isAdult: false, citySlug,
  };
}

const configSchema = z.object({ citySlug: z.string().min(1).max(120).default("new-york-city-us"), maxRecords: z.number().int().min(100).max(10000).default(2000) });

export const nycParksEvents: Connector = {
  id: "nyc-parks-events",
  name: "NYC Parks events (NYC Open Data)",
  entity: "EVENT",
  description: "NYC Parks events listing. The public dataset currently stops at 2019, so it yields no upcoming events.",
  defaultConfig: { citySlug: "new-york-city-us", maxRecords: 2000 },
  configSchema,
  license: "NYC Open Data Terms of Use",
  licenseUrl: "https://opendata.cityofnewyork.us/overview/#termsofuse",
  attribution: "NYC Parks via NYC Open Data",
  commercialUse: "UNVERIFIED",
  needsApiKey: false,
  cityConfigKey: "citySlug",
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const today = new Date().toISOString().slice(0, 10);
    for (let offset = 0; offset < cfg.maxRecords; offset += 1000) {
      const p = new URLSearchParams({ $where: `date >= '${today}T00:00:00'`, $order: "date ASC", $limit: "1000", $offset: String(offset) });
      const rows = requireArray(await fetchJson(`${API}?${p}`, { minIntervalMs: 500, signal: ctx.signal, label: "NYC Open Data" }), "rows");
      if (rows.length) yield rows;
      if (rows.length < 1000) break;
    }
  },
  normalize(raw, ctx) {
    return normalizeNyc(raw as NycRow, ctx.city?.slug ?? String(ctx.config.citySlug));
  },
};
