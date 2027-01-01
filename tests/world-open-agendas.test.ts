import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  bigSightRows, decodeJapaneseCsv, normalizeBigSight, normalizeSeoul, seoulId, seoulCulture, tokyoBigSight, type SeoulRow,
} from "@/lib/aggregation/connectors/asia-agendas";
import { ODS_DAY, ODS_PRESETS, expandOdsDates, normalizeOdsRecord } from "@/lib/aggregation/connectors/opendatasoft";
import { SEED_SOURCES, getConnector } from "@/lib/aggregation/registry";
import { normalizedEventSchema } from "@/lib/aggregation/types";

// Recorded 2027-01-01 from the live sources (phone numbers, contact names and image links removed).
const dir = join(__dirname, "fixtures", "aggregation-open");
const fx = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const NOW = new Date("2027-01-01T12:00:00Z");
const valid = (e: unknown) => expect(normalizedEventSchema.safeParse(e).success).toBe(true);
const preset = (k: string) => ODS_PRESETS[k]!.config;
/** What the connector does: split date lists, then map every row. */
const run = (key: string, rows: Record<string, unknown>[]) =>
  rows.flatMap((r) => expandOdsDates(r, preset(key).mapping, preset(key).timezone, NOW)).map((r) => normalizeOdsRecord(r, preset(key)));

describe("Bologna cultural agenda", () => {
  const rows = fx("ods-bologna.json").results as Record<string, unknown>[];
  it("turns listed show days into one event per upcoming day", () => {
    const talks = run("ods-bologna", [rows[0]!]);
    expect(talks.map((e) => e!.externalId)).toEqual(["555303:2027-01-29", "555303:2027-03-03", "555303:2027-10-30"]);
    for (const e of talks) valid(e);
    expect(talks[0]).toMatchObject({ category: "community", citySlug: "bologna-it", startsAt: new Date("2027-01-28T23:00:00Z"), endsAt: new Date("2027-01-29T22:59:00Z") });
    expect(run("ods-bologna", [rows[1]!]).map((e) => e!.category)).toEqual(Array(6).fill("film"));
    expect(run("ods-bologna", [rows[2]!])[0]!.category).toBe("theatre");
  });
  it("keeps an exhibition as one run that ends at the end of its last day", () => {
    const [show] = run("ods-bologna", [rows[3]!]);
    valid(show);
    expect(show).toMatchObject({ externalId: "551204", category: "art", endsAt: new Date("2027-01-10T22:59:00Z") });
    expect(show!.lat).toBeCloseTo(44.4945, 3);
  });
  it("leaves rows with a single date and past-only lists alone", () => {
    const m = preset("ods-bologna").mapping;
    expect(expandOdsDates({ id: "1", date_multiple: "2027-02-01" }, m, "Europe/Rome", NOW)).toHaveLength(1);
    expect(expandOdsDates({ id: "1", date_multiple: "2026-02-01,2026-03-01" }, m, "Europe/Rome", NOW)).toEqual([]);
    const many = Array.from({ length: 20 }, (_, i) => `2027-02-${String(i + 1).padStart(2, "0")}`).join(",");
    expect(expandOdsDates({ id: "1", date_multiple: many }, m, "Europe/Rome", NOW)).toEqual([{ id: "1", date_multiple: many }]);
    expect(expandOdsDates({ id: "1", date_multiple: "2027-02-01,2027-02-03" }, m, "Europe/Rome", NOW)[1]![ODS_DAY]).toBe("2027-02-03");
  });
});

describe("Castilla y León cultural agenda", () => {
  const rows = fx("ods-castilla-y-leon.json").results as Record<string, unknown>[];
  it("reads local times such as '11:30 h.' and places events by coordinates", () => {
    const e = normalizeOdsRecord(rows[0]!, preset("ods-castilla-y-leon"))!;
    valid(e);
    expect(e).toMatchObject({ externalId: "1285700634939", category: "family", startsAt: new Date("2027-01-02T10:30:00Z"), endsAt: null, imageUrl: "" });
    expect(e.citySlug).toBeUndefined();
    expect(e.lat).not.toBeNull();
    expect(e.address).toContain("Soria");
  });
});

describe("Neuss events calendar", () => {
  const rows = fx("ods-neuss.json").results as Record<string, unknown>[];
  it("keeps the published UTC times and maps German categories", () => {
    const [market, show] = rows.map((r) => normalizeOdsRecord(r, preset("ods-neuss")));
    valid(market);
    expect(market).toMatchObject({ externalId: "7165", category: "food-drink", citySlug: "neuss-de", startsAt: new Date("2027-01-02T06:00:00Z"), endsAt: new Date("2027-01-02T13:00:00Z") });
    expect(show).toMatchObject({ category: "art", venueName: expect.stringContaining("Skulpturenhalle") });
  });
});

describe("Ghent tourist events", () => {
  const [market, exhibition] = fx("ods-gent.json").results as Record<string, unknown>[];
  it("drops standing markets listed for decades and keeps real date ranges", () => {
    expect(normalizeOdsRecord(market!, preset("ods-gent"))).toBeNull();
    const e = normalizeOdsRecord(exhibition!, { ...preset("ods-gent"), maxSpanDays: undefined })!;
    valid(e);
    expect(e).toMatchObject({ title: "BORDERS", endsAt: new Date("2027-04-11T21:59:00Z") });
    expect(e.citySlug).toBeUndefined();
  });
});

describe("Seoul cultural events", () => {
  const rows = fx("seoul-culture.json").culturalEventInfo.row as SeoulRow[];
  const all = rows.map((r) => normalizeSeoul(r, "seoul-kr", NOW));
  it("maps categories, local times and the portal id", () => {
    for (const e of all) valid(e);
    const recital = all[2]!;
    expect(recital).toMatchObject({ category: "concert", startsAt: new Date("2027-05-27T10:30:00Z"), endsAt: null, timezone: "Asia/Seoul", isFree: false, citySlug: "seoul-kr" });
    expect(recital.externalId).toBe("160661");
    expect(recital.lat).toBeCloseTo(37.502, 3);
    expect(recital.lng).toBeCloseTo(127.037, 3);
    expect(recital.imageUrl).toBe("");
  });
  it("treats multi-day runs as whole days and free-text times as notes", () => {
    const dance = all[0]!;
    expect(dance).toMatchObject({ category: "theatre", startsAt: new Date("2027-07-02T15:00:00Z"), endsAt: new Date("2027-07-04T14:59:00Z") });
    expect(dance.tags).toContain("all-day");
    expect(all[4]!.description).toContain("시간: 금요일 19:30, 주말 15:00");
  });
  it("drops past events, swaps reversed coordinates, and hashes rows without a link", () => {
    expect(normalizeSeoul(rows[0]!, "seoul-kr", new Date("2027-08-01T00:00:00Z"))).toBeNull();
    expect(normalizeSeoul({ ...rows[2]!, LAT: rows[2]!.LOT, LOT: rows[2]!.LAT }, "seoul-kr", NOW)!.lat).toBeCloseTo(37.502, 3);
    expect(seoulId({ TITLE: "A", STRTDATE: "2027-01-01", PLACE: "B" })).toMatch(/^h:[0-9a-f]{24}$/);
    expect(normalizeSeoul({ ...rows[2]!, CODENAME: "축제-문화/예술" }, "seoul-kr", NOW)!.category).toBe("cultural-festival");
    expect(normalizeSeoul({ ...rows[2]!, IS_FREE: "무료" }, "seoul-kr", NOW)!.isFree).toBe(true);
  });
});

describe("Tokyo Big Sight", () => {
  const csv = decodeJapaneseCsv(new Uint8Array(readFileSync(join(dir, "tokyo-big-sight.csv"))));
  const rows = bigSightRows(csv);
  it("decodes the Shift_JIS file and finds the columns by name", () => {
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ start: "2027/1/13", hall: "有明GYM-EX", mark: "▲" });
    expect(decodeJapaneseCsv(new TextEncoder().encode("\uFEFFa,b"))).toBe("a,b");
    expect(() => bigSightRows("a,b\n1,2")).toThrow(/columns changed/);
  });
  it("opens on the first day and closes early on the last day as marked", () => {
    const fair = normalizeBigSight(rows[0]!, "tokyo-jp", NOW)!;
    valid(fair);
    expect(fair).toMatchObject({ category: "business", isFree: true, startsAt: new Date("2027-01-13T01:00:00Z"), endsAt: new Date("2027-01-15T08:00:00Z"), lat: null, timezone: "Asia/Tokyo" });
    expect(fair.venueName).toContain("GYM-EX");
    const rose = normalizeBigSight(rows[1]!, "tokyo-jp", NOW)!;
    expect(rose).toMatchObject({ startsAt: new Date("2027-02-20T15:00:00Z"), endsAt: new Date("2027-02-21T14:59:00Z"), isFree: false, lat: 35.6298 });
    expect(rose.tags).toContain("all-day");
    expect(rose.category).not.toBe("business");
    expect(normalizeBigSight(rows[2]!, "tokyo-jp", NOW)!.endsAt).toEqual(new Date("2027-02-20T08:00:00Z"));
    expect(normalizeBigSight(rows[0]!, "tokyo-jp", new Date("2027-02-01T00:00:00Z"))).toBeNull();
  });
  it("keeps the same id across imports", () => {
    expect(normalizeBigSight(rows[0]!, "tokyo-jp", NOW)!.externalId).toBe(normalizeBigSight({ ...rows[0]!, about: "changed" }, "tokyo-jp", NOW)!.externalId);
  });
});

describe("registry", () => {
  it("seeds every new source switched off with a valid config and its own licence", () => {
    for (const key of ["ods-bologna", "ods-castilla-y-leon", "ods-neuss", "ods-gent", "seoul-culture", "tokyo-big-sight"]) {
      const s = SEED_SOURCES.find((x) => x.key === key)!, c = getConnector(s.connector)!;
      expect(s.enabled, key).toBe(false);
      expect(c.configSchema.safeParse({ ...c.defaultConfig, ...s.config }).success, key).toBe(true);
      expect(s.licence?.license || c.license, key).not.toBe("");
      expect(s.licence?.attribution || c.attribution, key).not.toBe("");
    }
    expect(seoulCulture.needsApiKey).toBe(true);
    expect(tokyoBigSight.needsApiKey).toBe(false);
  });
  it("refuses to run Seoul without a usable key", async () => {
    const it = seoulCulture.fetch({ sourceKey: "seoul-culture", config: seoulCulture.defaultConfig, log: () => {}, apiKey: "bad key/../" });
    await expect(it[Symbol.asyncIterator]().next()).rejects.toThrow(/no valid key/);
  });
});
