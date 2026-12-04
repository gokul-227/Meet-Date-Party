// GeoNames gazetteer (CC BY 4.0): countryInfo.txt + admin1CodesASCII.txt + cities15000.zip daily dumps.
// Upserts Country, Region and City (slug asciiname-countrycode, deduplicated on geonamesId) and marks the
// spec 6.4 launch cities as featured by looking their GeoNames ids up in the downloaded data by name+country.
import { z } from "zod";
import { db } from "@/lib/db";
import { politeFetch } from "../http";
import { cleanText } from "../text";
import type { Connector, NormalizedCity } from "../types";
import { unzipEntries } from "./unzip";

const BASE = "https://download.geonames.org/export/dump/";

/** Spec 6.4 launch cities as [candidate GeoNames names, country]. Coordinates/ids come from the data. */
export const FEATURED_CITIES: [string[], string][] = [
  [["Berlin"], "DE"], [["London"], "GB"], [["New York City", "New York"], "US"], [["Los Angeles"], "US"],
  [["San Francisco"], "US"], [["Amsterdam"], "NL"], [["Paris"], "FR"], [["Barcelona"], "ES"], [["Madrid"], "ES"],
  [["Lisbon", "Lisboa"], "PT"], [["Dubai"], "AE"], [["Singapore"], "SG"], [["Tokyo"], "JP"], [["Bangkok"], "TH"],
  [["Sydney"], "AU"], [["Melbourne"], "AU"], [["Toronto"], "CA"], [["Chicago"], "US"], [["Miami"], "US"],
  [["Prague", "Praha"], "CZ"], [["Vienna", "Wien"], "AT"], [["Zurich", "Zürich"], "CH"], [["Seoul"], "KR"],
  [["Hong Kong"], "HK"], [["Mumbai"], "IN"], [["Delhi", "New Delhi"], "IN"], [["Bengaluru", "Bangalore"], "IN"],
  [["Sao Paulo", "São Paulo"], "BR"], [["Mexico City", "Ciudad de Mexico"], "MX"], [["Cape Town"], "ZA"],
];

const tsvRows = (text: string) => text.split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));

const configSchema = z.object({ minPopulation: z.number().int().min(15000).max(10_000_000).default(15000), dataset: z.literal("cities15000").default("cities15000") });

export const geonamesCities: Connector = {
  id: "geonames-cities",
  name: "GeoNames cities (population ≥ 15,000)",
  entity: "CITY",
  description: "Countries, first-level regions and cities from the GeoNames daily dumps.",
  defaultConfig: { minPopulation: 15000, dataset: "cities15000" },
  configSchema,
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "GeoNames (geonames.org), CC BY 4.0",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  async beforeRun(ctx) {
    const countries = tsvRows(await (await politeFetch(BASE + "countryInfo.txt", { signal: ctx.signal, label: "GeoNames countryInfo" })).text());
    for (const c of countries) {
      const [code, iso3, , , name, , , , continent, , currency] = c;
      const gid = Number(c[16]);
      if (!/^[A-Z]{2}$/.test(code ?? "")) continue;
      const data = { iso3: iso3 || null, name: cleanText(name, 200), continent: continent || null, currency: currency || null, geonamesId: Number.isFinite(gid) && gid > 0 ? gid : null };
      await db.country.upsert({ where: { code }, create: { code, ...data }, update: data });
    }
    const admin1 = tsvRows(await (await politeFetch(BASE + "admin1CodesASCII.txt", { signal: ctx.signal, label: "GeoNames admin1" })).text());
    let regions = 0;
    const known = new Set((await db.country.findMany({ select: { code: true } })).map((c) => c.code));
    for (const [key, name] of admin1) {
      const [cc, code] = (key ?? "").split(".");
      if (!cc || !code || !known.has(cc)) continue;
      await db.region.upsert({ where: { countryCode_code: { countryCode: cc, code } }, create: { countryCode: cc, code, name: cleanText(name, 200) }, update: { name: cleanText(name, 200) } });
      regions++;
    }
    ctx.log("info", "geonames countries and regions upserted", { countries: known.size, regions });
  },
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const res = await politeFetch(BASE + "cities15000.zip", { signal: ctx.signal, timeoutMs: 180_000, label: "GeoNames cities15000.zip" });
    const files = unzipEntries(Buffer.from(await res.arrayBuffer()));
    const txt = files.get("cities15000.txt");
    if (!txt) throw new Error("cities15000.txt missing from archive.");
    const rows = tsvRows(txt.toString("utf8")).filter((r) => Number(r[14]) >= cfg.minPopulation);
    rows.sort((a, b) => Number(b[14]) - Number(a[14])); // larger cities claim the plain slug first
    for (let i = 0; i < rows.length; i += 500) yield rows.slice(i, i + 500);
  },
  normalize(raw) {
    const r = raw as string[];
    const gid = Number(r[0]);
    const rec: NormalizedCity = {
      kind: "CITY",
      externalId: String(gid),
      geonamesId: gid,
      name: cleanText(r[1], 200),
      asciiName: cleanText(r[2], 200) || cleanText(r[1], 200),
      countryCode: r[8],
      admin1Code: r[10] || undefined,
      lat: Number(r[4]),
      lng: Number(r[5]),
      population: Math.max(0, Math.trunc(Number(r[14]) || 0)),
      timezone: r[17] || "UTC",
    };
    return rec;
  },
  async afterRun(ctx) {
    const found: string[] = [], missing: string[] = [];
    for (const [names, cc] of FEATURED_CITIES) {
      let hit: { id: string; slug: string } | null = null;
      for (const n of names) {
        hit = await db.city.findFirst({
          where: { countryCode: cc, OR: [{ asciiName: { equals: n, mode: "insensitive" } }, { name: { equals: n, mode: "insensitive" } }] },
          orderBy: { population: "desc" },
          select: { id: true, slug: true },
        });
        if (hit) break;
      }
      if (hit) {
        await db.city.update({ where: { id: hit.id }, data: { featured: true } });
        found.push(hit.slug);
      } else missing.push(`${names[0]}, ${cc}`);
    }
    ctx.log(missing.length ? "warn" : "info", "featured cities marked", { found: found.length, missing });
    return { featured: found.length, featuredMissing: missing };
  },
};
