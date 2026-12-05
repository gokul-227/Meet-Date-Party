// Wikimedia Commons images (P18) for venues/events imported from Wikidata and for cities (matched by GeoNames id,
// P1566). Stores the upload.wikimedia.org 960px thumbnail URL in imageUrl plus { author, license, licenseUrl,
// sourceUrl } in imageCredit, shown on detail pages. Only free licences that allow commercial reuse are kept
// (CC0, public domain, CC BY, CC BY-SA); NC/ND, fair use and unknown licences are skipped. Items checked without a
// usable image get imageCredit { provider: "none" } so they are not re-queried. Wikimedia API etiquette:
// sequential requests, ~1 per second, maxlag, a descriptive User-Agent without personal data.
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

const UA = "MeetDateParty-MediaBot/1.0 (https://meet-date-party.com/about; media backfill)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (!res) {
      await sleep(10_000);
      continue;
    }
    if (res.status === 429 || res.status === 503) {
      await sleep(Number(res.headers.get("retry-after") ?? 10) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url.slice(0, 80)}`);
    await sleep(1000);
    return (await res.json()) as T;
  }
  throw new Error("rate limited");
}

const strip = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 200);

/** Free licence that allows commercial reuse with attribution. */
export function freeLicence(short: string): boolean {
  const s = short.toLowerCase();
  if (/\bnc\b|non-?commercial|\bnd\b|no ?deriv|fair use|copyrighted/.test(s)) return false;
  return /^cc0|public domain|^pd\b|^pd-|^cc[ -]by(-sa)?\b|^cc by(-sa)? \d/.test(s);
}

type Credit = { author: string; license: string; licenseUrl: string; sourceUrl: string; provider: "wikimedia-commons" };

/** File names (without "File:") → thumbnail URL + credit, for free-licence files only. */
export async function commonsInfo(files: string[]): Promise<Map<string, { url: string; credit: Credit }>> {
  const out = new Map<string, { url: string; credit: Credit }>();
  for (let i = 0; i < files.length; i += 40) {
    const batch = files.slice(i, i + 40);
    const titles = batch.map((f) => `File:${f}`).join("|");
    const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&maxlag=5&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=960&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist&titles=${encodeURIComponent(titles)}`;
    type R = { query?: { normalized?: { from: string; to: string }[]; pages?: Record<string, { title: string; imageinfo?: { thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }[] }> } };
    const d = await getJson<R>(u);
    const norm = new Map((d.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of Object.values(d.query?.pages ?? {})) {
      const ii = p.imageinfo?.[0];
      const m = ii?.extmetadata ?? {};
      const lic = strip(m.LicenseShortName?.value ?? "");
      if (!ii?.thumburl || !/^https:\/\/upload\.wikimedia\.org\//.test(ii.thumburl) || !freeLicence(lic)) continue;
      const name = (norm.get(p.title) ?? p.title).replace(/^File:/, "");
      out.set(name.replace(/_/g, " "), {
        url: ii.thumburl,
        credit: { author: strip(m.Artist?.value ?? "") || "Unknown author", license: lic, licenseUrl: m.LicenseUrl?.value ?? "", sourceUrl: ii.descriptionurl ?? "", provider: "wikimedia-commons" },
      });
    }
  }
  return out;
}

/** QIDs → P18 file name via wbgetentities. */
async function p18(qids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < qids.length; i += 50) {
    const ids = qids.slice(i, i + 50).join("|");
    type R = { entities?: Record<string, { claims?: { P18?: { mainsnak?: { datavalue?: { value?: string } } }[] } }> };
    const d = await getJson<R>(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&maxlag=5&props=claims&ids=${ids}`);
    for (const [q, e] of Object.entries(d.entities ?? {})) {
      const f = e.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (f) out.set(q, f.replace(/_/g, " "));
    }
  }
  return out;
}

const NONE = { provider: "none" } as Prisma.InputJsonValue;

async function backfillWikidataEntities(kind: "VENUE" | "EVENT", sourceKey: string, limit: number, log: (s: string) => void) {
  const src = await db.dataSource.findUnique({ where: { key: sourceKey }, select: { id: true } });
  if (!src) return 0;
  const rows: { entityId: string; externalId: string }[] =
    kind === "VENUE"
      ? await db.$queryRaw`SELECT sr."entityId", sr."externalId" FROM "SourceRecord" sr JOIN "Venue" v ON v.id = sr."entityId"
          WHERE sr."sourceId" = ${src.id} AND sr."entityType" = 'VENUE' AND v."imageUrl" = '' AND v."imageCredit" IS NULL LIMIT ${limit}`
      : await db.$queryRaw`SELECT sr."entityId", sr."externalId" FROM "SourceRecord" sr JOIN "Event" e ON e.id = sr."entityId"
          WHERE sr."sourceId" = ${src.id} AND sr."entityType" = 'EVENT' AND e."imageUrl" = '' AND e."imageCredit" IS NULL LIMIT ${limit}`;
  const qrows = rows.filter((r) => /^Q\d+$/.test(r.externalId));
  if (!qrows.length) return 0;
  const files = await p18(qrows.map((r) => r.externalId));
  const info = await commonsInfo([...new Set(files.values())]);
  let set = 0;
  for (const r of qrows) {
    const f = files.get(r.externalId);
    const hit = f ? info.get(f) : undefined;
    const data = hit ? { imageUrl: hit.url, imageCredit: hit.credit as Prisma.InputJsonValue } : { imageCredit: NONE };
    if (kind === "VENUE") await db.venue.update({ where: { id: r.entityId }, data });
    else await db.event.update({ where: { id: r.entityId }, data });
    if (hit) set++;
  }
  log(`commons: ${kind.toLowerCase()}s checked ${qrows.length}, images ${set}`);
  return qrows.length;
}

/** Cities by GeoNames id → Wikidata item → P18 (largest cities first). */
async function backfillCities(limit: number, log: (s: string) => void) {
  const cities = await db.city.findMany({
    where: { imageUrl: "", imageCredit: { equals: Prisma.DbNull }, geonamesId: { not: null } },
    orderBy: [{ featured: "desc" }, { population: "desc" }],
    take: limit,
    select: { id: true, geonamesId: true },
  });
  if (!cities.length) return 0;
  let set = 0;
  for (let i = 0; i < cities.length; i += 80) {
    const batch = cities.slice(i, i + 80);
    const values = batch.map((c) => `"${c.geonamesId}"`).join(" ");
    const q = `SELECT ?g ?item ?img WHERE { VALUES ?g { ${values} } ?item wdt:P1566 ?g . OPTIONAL { ?item wdt:P18 ?img } }`;
    type R = { results: { bindings: { g: { value: string }; item: { value: string }; img?: { value: string } }[] } };
    const d = await getJson<R>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`);
    const byG = new Map<string, { qid: string; file?: string }>();
    for (const b of d.results.bindings) {
      if (byG.get(b.g.value)?.file) continue;
      const file = b.img ? decodeURIComponent(b.img.value.split("/Special:FilePath/")[1] ?? "").replace(/_/g, " ") : undefined;
      byG.set(b.g.value, { qid: b.item.value.split("/").pop()!, file: file || undefined });
    }
    const info = await commonsInfo([...new Set([...byG.values()].map((v) => v.file).filter((f): f is string => !!f))]);
    for (const c of batch) {
      const m = byG.get(String(c.geonamesId));
      const hit = m?.file ? info.get(m.file) : undefined;
      await db.city.update({
        where: { id: c.id },
        data: { ...(m ? { wikidataId: m.qid } : {}), ...(hit ? { imageUrl: hit.url, imageCredit: hit.credit as Prisma.InputJsonValue } : { imageCredit: NONE }) },
      });
      if (hit) set++;
    }
  }
  log(`commons: cities checked ${cities.length}, images ${set}`);
  return cities.length;
}

export async function backfillCommons(opts: { limit: number; citiesLimit?: number; log?: (s: string) => void }) {
  const log = opts.log ?? console.log;
  const v = await backfillWikidataEntities("VENUE", "wikidata-venues", opts.limit, log);
  const e = await backfillWikidataEntities("EVENT", "wikidata-events", opts.limit, log);
  const c = await backfillCities(opts.citiesLimit ?? Math.min(opts.limit, 400), log);
  return { venues: v, events: e, cities: c };
}
