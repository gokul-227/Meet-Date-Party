// Unit tests for the sports connectors (football-data.org, TheSportsDB) and city matching. HANDCRAFTED FIXTURES
// in tests/fixtures/aggregation-sports/ shaped like the live APIs; no network, no DB.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeFdMatch, throttleDelayMs, type FdMatch } from "@/lib/aggregation/connectors/football-data";
import { normalizeTsdbEvent, type TsdbEvent } from "@/lib/aggregation/connectors/thesportsdb";
import { matchCityByName, matchCityInAddress, type CityCandidate } from "@/lib/aggregation/sports-geo";
import { CONNECTORS, SEED_SOURCES } from "@/lib/aggregation/registry";
import { normalizedSchema } from "@/lib/aggregation/types";

const fx = (name: string) => JSON.parse(readFileSync(join(__dirname, "fixtures/aggregation-sports", name), "utf8"));
const valid = (r: unknown) => expect(normalizedSchema.safeParse(r).success).toBe(true);

const DE: CityCandidate[] = [
  { slug: "berlin-de", name: "Berlin", asciiName: "Berlin", population: 3_400_000 },
  { slug: "munich-de", name: "Munich", asciiName: "Munich", population: 1_260_000 },
  { slug: "dortmund-de", name: "Dortmund", asciiName: "Dortmund", population: 588_000 },
  { slug: "tiny-de", name: "Park", asciiName: "Park", population: 300 },
];

describe("sports city matching", () => {
  it("finds the city inside a club address, including local spellings", () => {
    expect(matchCityInAddress("Rheinlanddamm 207-209 Dortmund 44137", DE)?.slug).toBe("dortmund-de");
    expect(matchCityInAddress("Säbenerstr. 51 München 81547", DE)?.slug).toBe("munich-de");
    expect(matchCityInAddress("Hanns-Braun-Straße, Friesenhaus 2 Berlin 14053", DE)?.slug).toBe("berlin-de");
    expect(matchCityInAddress("Villa Park Somewhere B6 6HE", DE)).toBeNull();
  });
  it("matches a venue city by exact folded name", () => {
    expect(matchCityByName("munchen", DE)?.slug).toBe("munich-de");
    expect(matchCityByName("Atlantis", DE)).toBeNull();
  });
});

describe("football-data.org", () => {
  const [ok, finished, noHome] = fx("football-data.json").matches as FdMatch[];
  const raw = (match: FdMatch) => ({ match, venue: "Olympiastadion", address: "Hanns-Braun-Straße Berlin 14053", citySlug: "berlin-de" });
  it("maps a timed match to a sports event in the home city", () => {
    const e = normalizeFdMatch(raw(ok!))!;
    valid(e);
    expect(e.title).toBe("Hertha BSC vs FC Schalke 04 — 2. Bundesliga");
    expect(e.category).toBe("sports");
    expect(e.citySlug).toBe("berlin-de");
    expect(e.startsAt.toISOString()).toBe("2027-01-16T14:30:00.000Z");
    expect(e.venueName).toBe("Olympiastadion");
  });
  it("skips finished matches, unknown teams and matches without a city", () => {
    expect(normalizeFdMatch(raw(finished!))).toBeNull();
    expect(normalizeFdMatch(raw(noHome!))).toBeNull();
    expect(normalizeFdMatch({ ...raw(ok!), citySlug: "" })).toBeNull();
  });
  it("throttles on the rate-limit headers", () => {
    expect(throttleDelayMs("9", "60")).toBe(0);
    expect(throttleDelayMs("1", "42")).toBe(42_500);
    expect(throttleDelayMs("0", null)).toBe(60_500);
    expect(throttleDelayMs(null, null)).toBe(0);
  });
});

describe("TheSportsDB", () => {
  const [nfl, postponed, f1] = fx("thesportsdb.json").events as TsdbEvent[];
  it("maps an upcoming game with UTC timestamp", () => {
    const e = normalizeTsdbEvent({ event: nfl!, citySlug: "atlanta-us" })!;
    valid(e);
    expect(e.title).toBe("Atlanta Falcons vs Detroit Lions — NFL");
    expect(e.startsAt.toISOString()).toBe("2027-01-10T18:00:00.000Z");
    expect(e.tags).toContain("american-football");
  });
  it("uses date+time when no timestamp and skips postponed events", () => {
    const e = normalizeTsdbEvent({ event: f1!, citySlug: "abu-dhabi-ae" })!;
    valid(e);
    expect(e.title).toBe("Abu Dhabi Grand Prix — Formula 1");
    expect(normalizeTsdbEvent({ event: postponed!, citySlug: "x" })).toBeNull();
  });
});

describe("registry", () => {
  it("registers both sports connectors with honest licence flags, seeded disabled", () => {
    expect(CONNECTORS["football-data"]?.needsApiKey).toBe(true);
    expect(CONNECTORS["football-data"]?.attribution).toBe("Football data provided by the Football-Data.org API");
    expect(CONNECTORS["thesportsdb"]?.commercialUse).toBe("RESTRICTED");
    for (const k of ["football-data", "thesportsdb"]) expect(SEED_SOURCES.find((s) => s.key === k)?.enabled).toBe(false);
  });
});
