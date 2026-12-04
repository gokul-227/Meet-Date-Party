// Optional Wikidata (CC0) enrichment: City.wikidataId and population by GeoNames id (P1566) via SPARQL.
import { z } from "zod";
import { db } from "@/lib/db";
import { fetchJson, requireArray } from "../http";
import type { Connector, NormalizedCity } from "../types";

const SPARQL = "https://query.wikidata.org/sparql";
const configSchema = z.object({ limit: z.number().int().min(1).max(20000).default(1000), featuredOnly: z.boolean().default(false), updatePopulation: z.boolean().default(true) });
type Binding = { item?: { value: string }; gn?: { value: string }; pop?: { value: string } };

export function normalizeWikidata(b: Binding, updatePopulation: boolean): NormalizedCity | null {
  const qid = b.item?.value.split("/").pop();
  const gid = Number(b.gn?.value);
  if (!qid || !/^Q\d+$/.test(qid) || !Number.isInteger(gid) || gid <= 0) return null;
  const pop = Math.trunc(Number(b.pop?.value));
  return { kind: "CITY", externalId: `${gid}`, enrichOnly: true, geonamesId: gid, wikidataId: qid, ...(updatePopulation && pop > 0 ? { population: pop } : {}) };
}

export const wikidataCities: Connector = {
  id: "wikidata-cities",
  name: "Wikidata city enrichment",
  entity: "CITY",
  description: "Adds Wikidata ids and current population to cities already imported from GeoNames.",
  defaultConfig: { limit: 1000, featuredOnly: false, updatePopulation: true },
  configSchema,
  license: "CC0 1.0",
  licenseUrl: "https://www.wikidata.org/wiki/Wikidata:Licensing",
  attribution: "Wikidata (CC0)",
  commercialUse: "ALLOWED",
  needsApiKey: false,
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const cities = await db.city.findMany({ where: { geonamesId: { not: null }, ...(cfg.featuredOnly ? { featured: true } : {}) }, orderBy: { population: "desc" }, take: cfg.limit, select: { geonamesId: true } });
    for (let i = 0; i < cities.length; i += 200) {
      const values = cities.slice(i, i + 200).map((c) => `"${c.geonamesId}"`).join(" ");
      const query = `SELECT ?item ?gn (MAX(?p) AS ?pop) WHERE { VALUES ?gn { ${values} } ?item wdt:P1566 ?gn . OPTIONAL { ?item wdt:P1082 ?p } } GROUP BY ?item ?gn`;
      const data = await fetchJson<{ results?: { bindings?: unknown } }>(SPARQL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/sparql-results+json" },
        body: "query=" + encodeURIComponent(query),
        minIntervalMs: 1000,
        timeoutMs: 90_000,
        signal: ctx.signal,
        label: "Wikidata SPARQL",
      });
      yield requireArray(data.results?.bindings, "bindings");
    }
  },
  normalize(raw, ctx) {
    return normalizeWikidata(raw as Binding, configSchema.parse(ctx.config).updatePopulation);
  },
};
