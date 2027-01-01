import { z } from "zod";
import { db } from "@/lib/db";
import { contentHash } from "../hash";
import { politeFetch, readCapped } from "../http";
import { cleanText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";
import { parseLocalDateTime } from "./opendatasoft";

const configSchema = z.object({ maxEvents: z.number().int().min(1).max(2000).default(500) });
const row = z.object({
  name: z.string().min(1).max(300), url: z.string().max(2000).url(),
  startDate: z.string().date(), endDate: z.string().date(),
  city: z.string().min(1).max(120), country: z.string().min(1).max(80),
  online: z.literal(false),
});
type Conference = z.infer<typeof row>;
type City = { slug: string; timezone: string };

// English labels in the feed can differ from GeoNames primary names.
const countries = new Map([
  ["U.S.A.", "US"], ["U.K.", "GB"], ["South Korea", "KR"], ["Czech Republic", "CZ"], ["Turkey", "TR"],
]);
const aliases = new Map([
  ["India/Bangalore", "Bengaluru"], ["U.K./Newcastle-Upon-Tyne", "Newcastle upon Tyne"],
  ["Germany/Cologne", "Köln"], ["Italy/Rome", "Roma"], ["Denmark/Copenhagen", "København"],
  ["Portugal/Lisbon", "Lisboa"], ["Czech Republic/Prague", "Praha"], ["Serbia/Belgrade", "Beograd"],
]);

async function locate(c: Conference): Promise<City | null> {
  const code = countries.get(c.country);
  const parts = code === "US" ? /^(.+), ([A-Z]{2})$/.exec(c.city) : null;
  if (code === "US" && !parts) return null;
  const name = parts?.[1] ?? c.city;
  const alias = aliases.get(c.country + "/" + name);
  const names = alias ? [name, alias] : [name];
  const matches = await db.city.findMany({
    where: {
      ...(code ? { countryCode: code } : { country: { name: c.country } }),
      ...(parts ? { region: { code: parts[2] } } : {}),
      OR: [{ name: { in: names } }, { asciiName: { in: names } }],
    },
    select: { slug: true, timezone: true }, take: 2,
  });
  return matches.length === 1 ? matches[0]! : null;
}

export function conferenceEvent(c: Conference, city: City): NormalizedEvent | null {
  const title = cleanText(c.name, 300);
  const externalUrl = httpOrEmpty(c.url);
  const startsAt = parseLocalDateTime(c.startDate, null, city.timezone);
  const endsAt = parseLocalDateTime(c.endDate, "23:59", city.timezone);
  if (!title || !externalUrl || !startsAt || !endsAt || endsAt <= startsAt) return null;
  return {
    kind: "EVENT", externalId: contentHash([city.slug, title.toLowerCase(), c.startDate]),
    title, description: "Dates only. Check the conference website for hours and venue. Source: confs.tech contributors (MIT).",
    category: "conference", tags: ["tech"], genres: [], startsAt, endsAt, timezone: city.timezone,
    citySlug: city.slug, address: "", venueName: "", lat: null, lng: null,
    isFree: false, priceMinCents: null, priceMaxCents: null, ticketUrl: "", externalUrl,
    imageUrl: "", recurrence: "", isAdult: false,
  };
}

// A topic file is one upstream page. Replay validated fields on 304 so a failed
// write or a newly seeded city can be picked up without downloading it again.
const cache = new Map<string, { etag: string; rows: Conference[] }>();
async function topic(path: string, signal?: AbortSignal) {
  const saved = cache.get(path);
  const res = await politeFetch("https://raw.githubusercontent.com/tech-conferences/conference-data/main/conferences/" + path, {
    label: "confs.tech", signal, minIntervalMs: 1200, acceptNotModified: !!saved,
    headers: saved ? { "If-None-Match": saved.etag } : {},
  });
  if (res.status === 304 && saved) return saved.rows;
  const data = z.array(z.unknown()).parse(JSON.parse(await readCapped(res, 1048576, "confs.tech")));
  const rows = data.flatMap(value => {
    const parsed = row.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
  cache.delete(path);
  const etag = res.headers.get("etag");
  if (etag && rows.length <= 100) {
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(path, { etag, rows });
  }
  return rows;
}

export const conferences: Connector = {
  id: "confs-tech", name: "Worldwide tech conferences (confs.tech)", entity: "EVENT",
  description: "In-person conferences with local dates. Seed cities and regions first.",
  defaultConfig: { maxEvents: 500 }, configSchema, needsApiKey: false,
  license: "MIT", licenseUrl: "https://github.com/tech-conferences/conference-data/blob/main/LICENSE.md",
  attribution: "confs.tech contributors (MIT) — /confs-tech-license.txt", commercialUse: "ALLOWED",
  async *fetch(ctx) {
    const { maxEvents } = configSchema.parse(ctx.config);
    const now = new Date();
    const seen = new Set<string>();
    const cities = new Map<string, City | null>();
    let pages = 0;
    let scanned = 0;
    for (const year of [now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
      const index = await politeFetch("https://api.github.com/repos/tech-conferences/conference-data/contents/conferences/" + year, {
        signal: ctx.signal, minIntervalMs: 1200, label: "Conference index",
      }).catch(error => {
        if (year > now.getUTCFullYear() && error instanceof SourceFetchError && error.message.endsWith("HTTP 404")) return null;
        throw error;
      });
      if (!index) break;
      const files = z.array(z.object({ name: z.string() })).parse(JSON.parse(await readCapped(index, 524288, "Conference index")));
      for (const { name } of files) {
        if (!/^[a-z0-9-]+\.json$/.test(name)) continue;
        if (++pages > 100) return;
        const batch: NormalizedEvent[] = [];
        for (const c of await topic(year + "/" + name, ctx.signal)) {
          if (++scanned > 5000) {
            if (batch.length) yield batch;
            return;
          }
          if (Date.parse(c.endDate) + 2 * 86400000 < now.getTime()) continue;
          const key = JSON.stringify([c.country, c.city]);
          if (!cities.has(key)) cities.set(key, await locate(c));
          const city = cities.get(key);
          const event = city && conferenceEvent(c, city);
          if (!event || !event.endsAt || event.endsAt < now || seen.has(event.externalId)) continue;
          seen.add(event.externalId);
          batch.push(event);
          if (batch.length === 100 || seen.size === maxEvents) yield batch.splice(0);
          if (seen.size === maxEvents) return;
        }
        if (batch.length) yield batch;
      }
    }
  },
  normalize: raw => raw as NormalizedEvent,
};
