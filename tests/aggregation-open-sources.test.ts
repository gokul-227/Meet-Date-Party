// Fixture tests for the OSM (tiled + parks/museums), Wikidata venue/event and open-feed connectors.
// All inputs are HANDCRAFTED FIXTURES in tests/fixtures/aggregation-open/ (no real records, no network).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeOsmElement, overpassBboxQuery, radiusTiles } from "@/lib/aggregation/connectors/osm-overpass";
import { groupVenueRows, normalizeWdEvent, normalizeWdVenue, parseWktPoint, wdEventQuery, type WdBinding } from "@/lib/aggregation/connectors/wikidata-places";
import { jsonItems, normalizeFeedItem, OPEN_FEED_PRESETS, parseFeedDate, rssItems } from "@/lib/aggregation/connectors/open-feed";
import { CONNECTORS, SEED_SOURCES } from "@/lib/aggregation/registry";
import { normalizedSchema } from "@/lib/aggregation/types";

const raw = (name: string) => readFileSync(join(__dirname, "fixtures/aggregation-open", name), "utf8");
const fx = (name: string) => JSON.parse(raw(name));
const valid = (r: unknown) => expect(normalizedSchema.safeParse(r).success).toBe(true);
const now = new Date("2026-12-04T00:00:00Z");

describe("osm-overpass tiling and culture groups", () => {
  it("normalizes parks, museums and galleries, keyed by osm type/id", () => {
    const els = fx("overpass-extra.json").elements;
    const out = els.map((e: never) => normalizeOsmElement(e, "berlin-de"));
    out.filter(Boolean).forEach(valid);
    expect(out[0]).toMatchObject({ externalId: "way/101", category: "OTHER", lat: 52.51 });
    expect(out[0].tags).toContain("park");
    expect(out[1]).toMatchObject({ externalId: "node/102", category: "EVENT_SPACE", website: "https://example.test/m" });
    expect(out[1].tags).toContain("museum");
    expect(out[2].tags).toContain("gallery");
    expect(out[3]).toBeNull(); // unnamed
  });
  it("covers the radius with tiles and builds bbox queries", () => {
    const tiles = radiusTiles(52.52, 13.405, 6, 4);
    expect(tiles.length).toBeGreaterThan(4);
    expect(tiles.length).toBeLessThanOrEqual(9);
    for (const t of tiles) expect(t.n).toBeGreaterThan(t.s);
    const q = overpassBboxQuery(tiles[0]!, ["BAR"], 60, ["PARKS"]);
    expect(q).toContain('nwr["amenity"="bar"]["name"](');
    expect(q).toContain('"leisure"="park"');
    expect(radiusTiles(0, 0, 5, 0.5).length).toBeLessThan(400); // corner tiles dropped
  });
});

describe("wikidata-places", () => {
  it("groups classes per item and normalizes venues", () => {
    const rows = groupVenueRows(fx("wikidata-venues.json") as WdBinding[]);
    expect(rows).toHaveLength(3);
    const v = rows.map((r) => normalizeWdVenue(r, "berlin-de"));
    valid(v[0]);
    expect(v[0]).toMatchObject({ externalId: "Q900001", category: "CONCERT_HALL", lat: 52.5137, lng: 13.3916, website: "https://example.test/konzerthaus" });
    expect(v[1]).toBeNull(); // label is just the Q-id
    expect(v[2]).toMatchObject({ category: "EVENT_SPACE", website: "" });
    expect(parseWktPoint("Point(200 10)")).toBeNull();
  });
  it("keeps only dated, upcoming editions", () => {
    const rows = fx("wikidata-events.json") as WdBinding[];
    const e = normalizeWdEvent(rows[0]!, { citySlug: "berlin-de", now })!;
    valid(e);
    expect(e).toMatchObject({ externalId: "Q910001", venueName: "Fixture Hall", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Fixture.jpg" });
    expect(e.startsAt.toISOString()).toBe("2027-11-01T00:00:00.000Z");
    expect(e.endsAt!.toISOString()).toBe("2027-11-04T23:59:59.000Z");
    expect(normalizeWdEvent(rows[1]!, { now })).toBeNull();
    expect(normalizeWdEvent(rows[2]!, { now })).toBeNull();
    expect(wdEventQuery(52.5, 13.4, 30, "en", 10, now)).toContain('"2026-12-03T00:00:00Z"');
  });
});

describe("open-feed", () => {
  it("maps the berlin.de JSON export with DD.MM.YYYY dates", () => {
    const p = OPEN_FEED_PRESETS["feed-berlin-weihnachtsmaerkte"]!;
    const cfg = { category: "auto" as const, horizonDays: 365, tags: [], itemsPath: "", dateFormat: "iso" as const, ...p.config, fields: p.config.fields! };
    const items = jsonItems(fx("berlin-feed.json"), cfg);
    expect(items).toHaveLength(3);
    const e = normalizeFeedItem(items[0]!, cfg, "Europe/Berlin", now)!;
    valid(e);
    expect(e).toMatchObject({ externalId: "1", title: "Fixture Wintermarkt", address: "Teststraße 1, 10115", externalUrl: "https://example.test/winter", lat: null, description: "Glühwein & Musik" });
    expect(e.startsAt.toISOString()).toBe("2026-12-19T23:00:00.000Z");
    expect(e.endsAt!.toISOString()).toBe("2026-12-23T22:59:00.000Z");
    expect(e.tags).toEqual(expect.arrayContaining(["christmas-market", "all-day"]));
    expect(normalizeFeedItem(items[1]!, cfg, "Europe/Berlin", now)).toBeNull(); // past
    expect(normalizeFeedItem(items[2]!, cfg, "Europe/Berlin", now)).toBeNull(); // no date
  });
  it("parses RSS event-module items and never uses pubDate as the event date", () => {
    const items = rssItems(raw("feed.rss"));
    expect(items).toHaveLength(2);
    const cfg = { citySlug: "berlin-de", category: "auto" as const, horizonDays: 365, tags: [], dateFormat: "iso" as const };
    const e = normalizeFeedItem(items[0]!, cfg, "Europe/Berlin", now)!;
    valid(e);
    expect(e).toMatchObject({ externalId: "evt-1", title: "Open-air Techno Night", category: "techno", venueName: "Fixture Club", lat: 52.5, lng: 13.4, externalUrl: "https://example.test/e/1" });
    expect(e.startsAt.toISOString()).toBe("2027-01-15T21:00:00.000Z");
    expect(normalizeFeedItem(items[1]!, cfg, "Europe/Berlin", now)).toBeNull();
    expect(parseFeedDate("2027-03-01", "iso", "Europe/Lisbon")).toMatchObject({ allDay: true });
  });
  it("registers connectors and seed rows with licences", () => {
    for (const id of ["wikidata-venues", "wikidata-events", "open-feed"]) expect(CONNECTORS[id]).toBeDefined();
    for (const key of ["osm-venues", "wikidata-venues", "wikidata-events", "feed-berlin-volksfeste", "feed-berlin-weihnachtsmaerkte"]) {
      const s = SEED_SOURCES.find((x) => x.key === key)!;
      expect(s).toBeDefined();
      const c = CONNECTORS[s.connector]!;
      expect((s.licence?.license ?? c.license).length).toBeGreaterThan(0);
      expect(c.configSchema.safeParse({ ...c.defaultConfig, ...s.config }).success).toBe(true);
    }
  });
});
