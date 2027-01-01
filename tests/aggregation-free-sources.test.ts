// Unit tests for the free open-data connectors and the event classifier. All inputs are HANDCRAFTED FIXTURES
// in tests/fixtures/aggregation-free/ (shaped like the live APIs, no real records, no network).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { classifyEvent } from "@/lib/aggregation/classify";
import { normalizeLinkedEvent, reusableImage, type LeEvent } from "@/lib/aggregation/connectors/linked-events";
import { normalizeBcn, type BcnRecord } from "@/lib/aggregation/connectors/barcelona-agenda";
import { ODS_PRESETS, normalizeOdsRecord, parseLocalDateTime, getPath } from "@/lib/aggregation/connectors/opendatasoft";
import { normalizeOdhEvent, type OdhEvent } from "@/lib/aggregation/connectors/opendatahub";
import { normalizeSgEvent, type SgEvent } from "@/lib/aggregation/connectors/seatgeek";
import { normalizeDatatourisme } from "@/lib/aggregation/connectors/datatourisme";
import { mapOsmTags, normalizeOsmElement, overpassQuery } from "@/lib/aggregation/connectors/osm-overpass";
import { normalizeKulturdaten, type KdEvent } from "@/lib/aggregation/connectors/kulturdaten-berlin";
import { normalizeMadrid, type MadridEvent } from "@/lib/aggregation/connectors/madrid-agenda";
import { normalizeLisbon, type LxEvent } from "@/lib/aggregation/connectors/lisbon-agenda";
import { CONNECTORS, SEED_SOURCES } from "@/lib/aggregation/registry";
import { normalizedSchema } from "@/lib/aggregation/types";

const fx = (name: string) => JSON.parse(readFileSync(join(__dirname, "fixtures/aggregation-free", name), "utf8"));
const valid = (r: unknown) => expect(normalizedSchema.safeParse(r).success).toBe(true);

describe("classifyEvent", () => {
  const c = (title: string, categories: string[] = [], description = "") => classifyEvent({ title, categories, description });
  it("maps tech, startup and professional events", () => {
    expect(c("Berlin Hackathon 2027").category).toBe("hackathon");
    expect(c("GenAI & LLM night").category).toBe("ai");
    expect(c("Founders pitch night").category).toBe("startup");
    expect(c("TypeScript Meetup #12").category).toBe("developer");
    expect(c("TypeScript Meetup #12").tags).toContain("tech");
    expect(c("Kubernetes Summit").category).toBe("developer");
    expect(c("Annual Congress of Urbanism").category).toBe("conference");
    expect(c("Afterwork networking drinks").category).toBe("networking");
    expect(c("Company Christmas party").category).toBe("corporate");
    expect(c("Journée portes ouvertes", ["Université"]).category).toBe("college");
  });
  it("maps nightlife, music, festivals and culture", () => {
    expect(c("Techno all night").category).toBe("techno");
    expect(c("Concert de jazz").category).toBe("concert");
    expect(c("Festa Major de Gràcia").category).toBe("cultural-festival");
    expect(c("Open Air Music Festival").category).toBe("festival");
    expect(c("Hamlet", ["teatteritaide"]).category).toBe("theatre");
    expect(c("Kino: classic screening").category).toBe("film");
    expect(c("Speed dating 30-40").category).toBe("speed-dating");
    expect(c("Singles mixer").category).toBe("singles");
  });
  it("flags LGBTQ+ and age-gates adult content without false positives", () => {
    const pride = c("Pride Parade");
    expect(pride.category).toBe("lgbtq");
    expect(pride.tags).toContain("lgbtq");
    const adult = c("Fetish party", ["club"]);
    expect(adult).toMatchObject({ category: "adult", isAdult: true });
    expect(adult.tags).toContain("18+");
    expect(c("Soirée libertine").isAdult).toBe(true);
    expect(c("Sussex jazz sextet").isAdult).toBe(false);
    expect(c("Essex county fair").isAdult).toBe(false);
    expect(c("Concert: Opus Kink").isAdult).toBe(false);
    expect(c("Fondazione Istituto Liszt - XXX Stagione 2026/2027", ["musica"]).isAdult).toBe(false);
    expect(c("XXX Edición Feria del Libro").isAdult).toBe(false);
    expect(c("XXX night").isAdult).toBe(true);
    const gig = c("Club gig (18+)");
    expect(gig.isAdult).toBe(false);
    expect(gig.tags).toContain("age:18+");
    expect(c("Something unknown").category).toBe("other");
  });
});

describe("Linked Events (Helsinki)", () => {
  const rows = fx("linked-events.json").data as LeEvent[];
  it("normalizes, prefers English, keeps only cc_by images", () => {
    const e = normalizeLinkedEvent(rows[0]!, "helsinki-fi")!;
    valid(e);
    expect(e).toMatchObject({ externalId: "fixture:1", title: "Helsinki Python Meetup", category: "developer", isFree: true, lat: 60.17, lng: 24.94, citySlug: "helsinki-fi", venueName: "Fixture Hall" });
    expect(e.imageUrl).toBe("https://example.test/ccby.jpg");
    expect(e.description).toBe("Talks and networking");
  });
  it("never stores event_only images; non-Helsinki events resolve by coordinates", () => {
    const e = normalizeLinkedEvent(rows[1]!, "helsinki-fi")!;
    valid(e);
    expect(e.imageUrl).toBe("");
    expect(reusableImage([{ license: "event_only", url: "https://x.test/a.jpg" }])).toBe("");
    expect(e.citySlug).toBeUndefined();
    expect(e.category).toBe("theatre");
    expect(e.startsAt.toISOString()).toBe("2027-01-31T22:00:00.000Z"); // local midnight Helsinki
  });
  it("skips cancelled events", () => expect(normalizeLinkedEvent(rows[2]!, "helsinki-fi")).toBeNull());
});

describe("Barcelona agenda", () => {
  const rows = fx("barcelona.json") as BcnRecord[];
  const now = new Date("2026-12-04T00:00:00Z");
  it("normalizes upcoming events without images by default", () => {
    const e = normalizeBcn(rows[0]!, { citySlug: "barcelona-es", now })!;
    valid(e);
    expect(e).toMatchObject({ externalId: "1001", category: "concert", venueName: "Sala Fixture", lat: 41.385, isFree: true, imageUrl: "", externalUrl: "https://example.test/bcn" });
    expect(e.address).toBe("Carrer de la Prova 5, 08003 Barcelona");
    expect(normalizeBcn(rows[0]!, { citySlug: "barcelona-es", now, includeImages: true })!.imageUrl).toBe("https://example.test/img.jpg");
  });
  it("skips past and cancelled events", () => {
    expect(normalizeBcn(rows[1]!, { citySlug: "barcelona-es", now })).toBeNull();
    expect(normalizeBcn(rows[2]!, { citySlug: "barcelona-es", now })).toBeNull();
  });
});

describe("Opendatasoft generic", () => {
  const nantes = ODS_PRESETS["ods-nantes"]!.config;
  const rows = fx("ods-nantes.json").results as Record<string, unknown>[];
  it("maps fields, combines date + time in the source timezone, honours includeImages", () => {
    const e = normalizeOdsRecord(rows[0]!, nantes)!;
    valid(e);
    expect(e).toMatchObject({ externalId: "66133167_0", category: "hackathon", isFree: true, lat: 47.211704, lng: -1.574857, venueName: "Salle Fixture", citySlug: "nantes-fr", imageUrl: "" });
    expect(e.startsAt.toISOString()).toBe("2027-12-31T16:00:00.000Z");
    expect(e.endsAt?.toISOString()).toBe("2027-12-31T17:30:00.000Z");
    expect(e.externalUrl).toBe("https://example.test/hack");
    expect(normalizeOdsRecord(rows[0]!, { ...nantes, includeImages: true })!.imageUrl).toBe("https://img.example.test/a.jpg");
  });
  it("skips cancelled rows and parses helpers", () => {
    expect(normalizeOdsRecord(rows[1]!, nantes)).toBeNull();
    expect(getPath({ a: { b: 2 } }, "a.b")).toBe(2);
    expect(parseLocalDateTime("2027-06-01T10:00:00+00:00", null, "Europe/Paris")?.toISOString()).toBe("2027-06-01T10:00:00.000Z");
    expect(parseLocalDateTime("", null, "Europe/Paris")).toBeNull();
  });
  it("presets carry their own licence and are seeded disabled", () => {
    for (const key of Object.keys(ODS_PRESETS)) {
      const seed = SEED_SOURCES.find((s) => s.key === key)!;
      expect(seed.enabled).toBe(false);
      expect(seed.licence?.license).toMatch(/Licence Ouverte|CC BY 4\.0|Modellicentie Gratis Hergebruik/);
      expect(CONNECTORS[seed.connector]!.configSchema.safeParse(seed.config).success).toBe(true);
    }
  });
});

describe("Open Data Hub South Tyrol", () => {
  const rows = fx("opendatahub.json").Items as OdhEvent[];
  it("imports CC0 records only, keeps only CC0 images, resolves city by coordinates", () => {
    const e = normalizeOdhEvent(rows[0]!, "bolzano-it")!;
    valid(e);
    expect(e).toMatchObject({ title: "Wine tasting evening", category: "food-drink", imageUrl: "https://example.test/cc0.jpg", venueName: "Fixture Winery" });
    expect(e.citySlug).toBeUndefined();
    expect(normalizeOdhEvent(rows[1]!, "bolzano-it")).toBeNull();
  });
});

describe("SeatGeek", () => {
  it("normalizes events with prices and no images", () => {
    const e = normalizeSgEvent((fx("seatgeek.json").events as SgEvent[])[0]!, "new-york-city-us")!;
    valid(e);
    expect(e).toMatchObject({ externalId: "555", category: "concert", priceMinCents: 4550, priceMaxCents: 12000, currency: "USD", imageUrl: "", genres: ["rock"] });
    expect(e.startsAt.toISOString()).toBe("2027-05-01T01:00:00.000Z");
  });
});

describe("DATAtourisme", () => {
  const graph = fx("datatourisme.json")["@graph"] as Record<string, unknown>[];
  it("normalizes JSON-LD events and ignores non-events", () => {
    const e = normalizeDatatourisme(graph[0]!, "Europe/Paris", new Date("2026-12-04T00:00:00Z"))!;
    valid(e);
    expect(e).toMatchObject({ title: "Festival électro de la plage", category: "festival", lat: 43.55, lng: 7.01, externalUrl: "https://example.test/festival" });
    expect(e.address).toBe("Plage du Test, 06400 Cannes");
    expect(e.startsAt.toISOString()).toBe("2027-07-10T16:00:00.000Z");
    expect(normalizeDatatourisme(graph[1]!)).toBeNull();
  });
});

describe("OSM extended venue groups", () => {
  const els = fx("overpass.json").elements;
  it("maps theatres, campuses, hackerspaces, cinemas and flags 18+ venues", () => {
    const out = els.map((el: Parameters<typeof normalizeOsmElement>[0]) => normalizeOsmElement(el, "berlin-de"));
    out.filter(Boolean).forEach(valid);
    expect(out[0]).toMatchObject({ category: "EVENT_SPACE", adultOnly: false });
    expect(out[0].tags).toContain("theatre");
    expect(out[1].tags).toEqual(expect.arrayContaining(["campus", "university"]));
    expect(out[2]).toMatchObject({ category: "STARTUP_HUB" });
    expect(out[3]).toMatchObject({ category: "ADULT_VENUE", adultOnly: true });
    expect(out[3].tags).toContain("age:18+");
    expect(out[4].tags).toContain("cinema");
    expect(out[5]).toBeNull(); // shops are not venues
    expect(out[6].tags).toContain("lgbtq");
    expect(mapOsmTags({ amenity: "stripclub" })).toEqual({ category: "STRIP_CLUB", adultOnly: true });
  });
  it("builds one deduplicated Overpass query from categories + extra groups", () => {
    const q = overpassQuery(52.5, 13.4, 5000, ["NIGHTCLUB"], 120, ["NIGHTLIFE", "ADULT", "CAMPUS"]);
    expect(q.match(/"amenity"="nightclub"/g)).toHaveLength(1);
    expect(q).toContain('"amenity"="swingerclub"');
    expect(q).toContain('"amenity"="university"');
    expect(q).not.toContain("shop");
  });
});

describe("kulturdaten.berlin", () => {
  it("joins attraction + location and drops cancelled events", () => {
    const rows = fx("kulturdaten.json") as KdEvent[];
    const now = new Date("2026-12-04T00:00:00Z");
    const e = normalizeKulturdaten(rows[0]!, { citySlug: "berlin-de", now })!;
    valid(e);
    expect(e).toMatchObject({ externalId: "E_FIXTURE1", title: "Fixture Jazzkonzert", venueName: "Fixture Bibliothek", isFree: true, externalUrl: "https://www.example.test/jazz", imageUrl: "", lat: null });
    expect(e.address).toBe("Teststraße 1, 10115 Berlin");
    expect(e.startsAt.toISOString()).toBe("2027-03-05T18:30:00.000Z");
    expect(e.endsAt?.toISOString()).toBe("2027-03-05T21:00:00.000Z");
    expect(e.tags).toContain("music");
    expect(normalizeKulturdaten(rows[1]!, { citySlug: "berlin-de", now })).toBeNull();
  });
});

describe("Madrid agenda", () => {
  it("normalizes JSON-LD activities in Madrid time and skips past ones", () => {
    const g = fx("madrid.json")["@graph"] as MadridEvent[];
    const now = new Date("2026-12-04T00:00:00Z");
    const e = normalizeMadrid(g[0]!, { citySlug: "madrid-es", now })!;
    valid(e);
    expect(e).toMatchObject({ externalId: "900001", category: "concert", isFree: true, lat: 40.4148, venueName: "Centro Cultural Fixture", externalUrl: "https://www.madrid.es/fixture" });
    expect(e.address).toBe("Calle Principe 25, 28012 Madrid");
    expect(e.startsAt.toISOString()).toBe("2027-01-27T17:00:00.000Z");
    expect(normalizeMadrid(g[1]!, { citySlug: "madrid-es", now })).toBeNull();
  });
});

describe("Lisbon agenda", () => {
  it("normalizes AgendaLX records without images by default", () => {
    const rows = fx("lisbon.json") as LxEvent[];
    const now = new Date("2026-12-04T00:00:00Z");
    const e = normalizeLisbon(rows[0]!, { citySlug: "lisbon-pt", now })!;
    valid(e);
    expect(e).toMatchObject({ externalId: "70001", title: "Fixture – Teatro no Bairro", category: "theatre", isFree: true, venueName: "Teatro Fixture", imageUrl: "" });
    expect(e.startsAt.toISOString()).toBe("2027-02-10T21:30:00.000Z");
    expect(normalizeLisbon(rows[1]!, { citySlug: "lisbon-pt", now })).toBeNull();
    expect(CONNECTORS["lisbon-agenda"]).toBeDefined();
    expect(SEED_SOURCES.some((s) => s.key === "ods-openagenda-paris")).toBe(true);
  });
});
