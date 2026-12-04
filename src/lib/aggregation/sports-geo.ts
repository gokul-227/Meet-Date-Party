// City matching for sports connectors: football-data.org gives a free-text club address, TheSportsDB a venue
// city string. Both are matched against EXISTING City rows (never created); unmatched records are skipped.
import { db } from "@/lib/db";

export type CityCandidate = { slug: string; name: string; asciiName: string; population: number };

export const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Home nations / non-ISO area codes used by sports APIs. */
const SPECIAL: Record<string, string> = { ENG: "GB", SCO: "GB", WAL: "GB", NIR: "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB", usa: "US", "united states": "US" };

/** Exact (folded) city name; on ties the most populous wins. */
export function matchCityByName(name: string, cities: CityCandidate[]): CityCandidate | null {
  const n = fold(name);
  if (!n) return null;
  const ns = [n, withAliases(n)];
  return cities.filter((c) => ns.includes(fold(c.name)) || ns.includes(fold(c.asciiName))).sort((a, b) => b.population - a.population)[0] ?? null;
}

/** Local-language spellings found in club addresses → GeoNames English names stored on City. */
const ALIASES: Record<string, string> = {
  munchen: "munich", koln: "cologne", nurnberg: "nuremberg", milano: "milan", torino: "turin", roma: "rome", napoli: "naples",
  firenze: "florence", genova: "genoa", venezia: "venice", lisboa: "lisbon", sevilla: "seville", "den haag": "the hague",
  "s gravenhage": "the hague", hannover: "hanover", braunschweig: "brunswick", bruxelles: "brussels",
  lissabon: "lisbon", praha: "prague", athina: "athens", "donets k": "donetsk", vitoria: "vitoria gasteiz", hull: "kingston upon hull",
  brentford: "london",
};
const withAliases = (folded: string) => {
  let out = folded;
  for (const [k, v] of Object.entries(ALIASES)) out = out.replace(new RegExp(`(^| )${k}( |$)`, "g"), `$1${v}$2`);
  return out;
};

/** City whose name appears as whole words in a free-text address; most populous wins (min population 5k). */
export function matchCityInAddress(address: string, cities: CityCandidate[]): CityCandidate | null {
  const f = fold(address);
  if (f.length < 2) return null;
  const variants = [` ${f} `, ` ${withAliases(f)} `];
  let best: CityCandidate | null = null;
  for (const c of cities) {
    if (c.population < 5000) continue;
    const names = new Set([fold(c.name), fold(c.asciiName)].filter((x) => x.length >= 3));
    if ([...names].some((x) => variants.some((a) => a.includes(` ${x} `))) && (!best || c.population > best.population)) best = c;
  }
  return best;
}

/** Per-run resolver with caches: country (ISO2/ISO3/name) → cities. */
export function createCityResolver() {
  const countries = new Map<string, string | null>();
  const cities = new Map<string, CityCandidate[]>();
  async function country(code?: string | null, name?: string | null): Promise<string | null> {
    const key = `${code ?? ""}|${name ?? ""}`;
    if (countries.has(key)) return countries.get(key)!;
    let iso2: string | null = SPECIAL[code ?? ""] ?? SPECIAL[fold(name ?? "")] ?? null;
    if (!iso2 && code && code.length === 2) iso2 = (await db.country.findUnique({ where: { code: code.toUpperCase() }, select: { code: true } }))?.code ?? null;
    if (!iso2 && code && code.length === 3) iso2 = (await db.country.findUnique({ where: { iso3: code.toUpperCase() }, select: { code: true } }))?.code ?? null;
    if (!iso2 && name) iso2 = (await db.country.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { code: true } }))?.code ?? null;
    countries.set(key, iso2);
    return iso2;
  }
  async function list(iso2: string) {
    if (!cities.has(iso2)) cities.set(iso2, await db.city.findMany({ where: { countryCode: iso2 }, select: { slug: true, name: true, asciiName: true, population: true } }));
    return cities.get(iso2)!;
  }
  return {
    country,
    async byName(name: string, iso2: string | null) {
      return iso2 ? matchCityByName(name, await list(iso2)) : null;
    },
    async inAddress(address: string, iso2: string | null) {
      return iso2 ? matchCityInAddress(address, await list(iso2)) : null;
    },
  };
}
