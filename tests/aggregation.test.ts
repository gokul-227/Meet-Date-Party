// Unit tests for the aggregation engine. All inputs below are small HANDCRAFTED FIXTURES (not real imported data).
import { describe, expect, it } from "vitest";
import { parseIcal, parseIcalDate, parseDuration, unfold, zonedToUtc } from "@/lib/aggregation/connectors/ical-parser";
import { icalToNormalized } from "@/lib/aggregation/connectors/ical";
import { mapOsmTags, normalizeOsmElement, overpassQuery } from "@/lib/aggregation/connectors/osm-overpass";
import { mapTmClassification, normalizeTmEvent, type TmEvent } from "@/lib/aggregation/connectors/ticketmaster";
import { mapQfapTags, normalizeQfap } from "@/lib/aggregation/connectors/paris-quefaire";
import { normalizeWikidata } from "@/lib/aggregation/connectors/wikidata";
import { classifyChange, contentHash } from "@/lib/aggregation/hash";
import { eventDuplicateScore, similarity, venueDuplicateScore, CANDIDATE_THRESHOLD } from "@/lib/aggregation/dedupe";
import { decryptSecret, encryptSecret } from "@/lib/aggregation/crypto";
import { retryDelayMs } from "@/lib/aggregation/http";
import { normalizedSchema } from "@/lib/aggregation/types";
import { cleanRichText } from "@/lib/aggregation/text";

const FIXTURE_ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-TIMEZONE:Europe/Berlin",
  "BEGIN:VEVENT",
  "UID:fixture-1@example.test",
  "DTSTART;TZID=Europe/Berlin:20270115T190000",
  "DTEND;TZID=Europe/Berlin:20270115T230000",
  "SUMMARY:Fixture meetup\\, with comma",
  "DESCRIPTION:Line one\\nLine two that is folded",
  "  across lines",
  "LOCATION:Fixture Hall\\, Example Str. 1\\, Berlin",
  "CATEGORIES:Tech,Networking",
  "RRULE:FREQ=MONTHLY;BYDAY=3FR",
  "GEO:52.52;13.405",
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  "SUMMARY:alarm must not override",
  "END:VALARM",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:fixture-2@example.test",
  "DTSTART;VALUE=DATE:20270201",
  "DURATION:P1D",
  "SUMMARY:All-day fixture",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:fixture-3@example.test",
  "DTSTART:20270301T120000Z",
  "SUMMARY:Cancelled fixture",
  "STATUS:CANCELLED",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:fixture-4",
  "SUMMARY:No start",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("iCal parser", () => {
  it("unfolds continuation lines", () => {
    expect(unfold("A:one\r\n two\r\n\tthree\r\nB:x")).toEqual(["A:onetwothree", "B:x"]);
  });
  it("parses events, TZID, escapes, nested components, RRULE and GEO", () => {
    const { events, errors, calendarTz } = parseIcal(FIXTURE_ICS);
    expect(calendarTz).toBe("Europe/Berlin");
    expect(errors).toHaveLength(1);
    expect(events).toHaveLength(3);
    const e = events[0];
    expect(e.summary).toBe("Fixture meetup, with comma");
    expect(e.description).toBe("Line one\nLine two that is folded across lines");
    expect(e.start.toISOString()).toBe("2027-01-15T18:00:00.000Z"); // CET = UTC+1
    expect(e.end?.toISOString()).toBe("2027-01-15T22:00:00.000Z");
    expect(e.rrule).toBe("FREQ=MONTHLY;BYDAY=3FR");
    expect(e.categories).toEqual(["Tech", "Networking"]);
    expect(e.geo).toEqual({ lat: 52.52, lng: 13.405 });
    expect(e.location).toBe("Fixture Hall, Example Str. 1, Berlin");
  });
  it("handles DATE values with DURATION and floating times in the calendar zone", () => {
    const { events } = parseIcal(FIXTURE_ICS);
    const allDay = events[1];
    expect(allDay.allDay).toBe(true);
    expect(allDay.start.toISOString()).toBe("2027-01-31T23:00:00.000Z");
    expect(allDay.end!.getTime() - allDay.start.getTime()).toBe(86_400_000);
  });
  it("parses UTC, DST-shifted local times and durations", () => {
    expect(parseIcalDate("20270301T120000Z", {}, "Europe/Berlin")!.date.toISOString()).toBe("2027-03-01T12:00:00.000Z");
    expect(parseIcalDate("20270701T120000", { TZID: "America/New_York" }, "UTC")!.date.toISOString()).toBe("2027-07-01T16:00:00.000Z");
    expect(parseIcalDate("20270701T120000", { TZID: "Not/AZone" }, "UTC")!.date.toISOString()).toBe("2027-07-01T12:00:00.000Z");
    expect(parseIcalDate("garbage", {}, "UTC")).toBeNull();
    expect(parseDuration("PT2H30M")).toBe(9_000_000);
    expect(parseDuration("P1W")).toBe(604_800_000);
    expect(zonedToUtc(2027, 3, 28, 3, 30, 0, "Europe/Berlin").toISOString()).toBe("2027-03-28T01:30:00.000Z");
  });
  it("normalizes to a valid event and drops cancelled ones", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    const { events } = parseIcal(FIXTURE_ICS);
    const n = icalToNormalized(events[0], { citySlug: "berlin-de", category: "networking", now });
    expect(n).not.toBeNull();
    expect(normalizedSchema.safeParse(n).success).toBe(true);
    expect(n!.recurrence).toBe("FREQ=MONTHLY;BYDAY=3FR");
    expect(n!.externalId).toBe("fixture-1@example.test");
    expect(icalToNormalized(events[2], { citySlug: "berlin-de", category: "other", now })).toBeNull();
  });
});

describe("OSM tag mapping", () => {
  it("maps amenity/tourism/office/leisure tags to venue categories", () => {
    expect(mapOsmTags({ amenity: "bar" })?.category).toBe("BAR");
    expect(mapOsmTags({ amenity: "bar", rooftop: "yes" })?.category).toBe("ROOFTOP_BAR");
    expect(mapOsmTags({ amenity: "pub" })?.category).toBe("PUB");
    expect(mapOsmTags({ amenity: "nightclub" })?.category).toBe("NIGHTCLUB");
    expect(mapOsmTags({ amenity: "cafe" })?.category).toBe("CAFE");
    expect(mapOsmTags({ amenity: "restaurant" })?.category).toBe("RESTAURANT");
    expect(mapOsmTags({ amenity: "stripclub" })).toEqual({ category: "STRIP_CLUB", adultOnly: true });
    expect(mapOsmTags({ amenity: "events_venue" })?.category).toBe("EVENT_SPACE");
    expect(mapOsmTags({ amenity: "music_venue" })?.category).toBe("MUSIC_VENUE");
    expect(mapOsmTags({ amenity: "concert_hall" })?.category).toBe("CONCERT_HALL");
    expect(mapOsmTags({ tourism: "hotel" })?.category).toBe("HOTEL");
    expect(mapOsmTags({ office: "coworking" })?.category).toBe("COWORKING");
    expect(mapOsmTags({ leisure: "beach_resort", bar: "yes" })?.category).toBe("BEACH_CLUB");
    expect(mapOsmTags({ leisure: "beach_resort" })).toBeNull();
    expect(mapOsmTags({ shop: "bakery" })).toBeNull();
  });
  it("normalizes an element (way with center) keeping hours, website, phone and address", () => {
    const v = normalizeOsmElement(
      { type: "way", id: 42, center: { lat: 52.5, lon: 13.4 }, tags: { amenity: "bar", name: "Fixture Bar", opening_hours: "Mo-Su 18:00-02:00", website: "https://fixture.example", phone: "+49 30 000", "addr:street": "Teststr.", "addr:housenumber": "5", "addr:postcode": "10115", "addr:city": "Berlin", cuisine: "cocktails" } },
      "berlin-de",
    )!;
    expect(v.externalId).toBe("way/42");
    expect(v.address).toBe("Teststr. 5, 10115 Berlin");
    expect(v.openingHours).toBe("Mo-Su 18:00-02:00");
    expect(v.tags).toContain("cuisine:cocktails");
    expect(normalizedSchema.safeParse(v).success).toBe(true);
    expect(normalizeOsmElement({ type: "node", id: 1, lat: 1, lon: 1, tags: { amenity: "bar" } })).toBeNull(); // unnamed
  });
  it("builds one Overpass query for all categories", () => {
    const q = overpassQuery(52.5, 13.4, 5000, ["BAR", "COWORKING"], 90);
    expect(q).toContain('nwr["amenity"="bar"]["name"](around:5000,52.5,13.4);');
    expect(q).toContain('["office"="coworking"]');
    expect(q).toContain('["amenity"="coworking_space"]');
    expect(q.startsWith("[out:json][timeout:90];")).toBe(true);
  });
});

describe("Ticketmaster mapping", () => {
  const FIXTURE_TM: TmEvent = {
    id: "FIXTURE-TM-1",
    name: "Fixture Night",
    url: "https://www.ticketmaster.example/event/FIXTURE-TM-1",
    dates: { start: { localDate: "2027-05-01", localTime: "22:00:00", dateTime: "2027-05-01T20:00:00Z" }, timezone: "Europe/Berlin", status: { code: "onsale" } },
    classifications: [{ primary: true, segment: { name: "Music" }, genre: { name: "Dance/Electronic" }, subGenre: { name: "Techno" } }],
    priceRanges: [{ min: 25, max: 40.5, currency: "eur" }],
    images: [{ url: "https://img.example/small.jpg", width: 100, ratio: "4_3" }, { url: "https://img.example/wide.jpg", width: 1024, ratio: "16_9" }],
    _embedded: { venues: [{ name: "Fixture Club", address: { line1: "Club Str. 1" }, city: { name: "Berlin" }, postalCode: "10243", location: { latitude: "52.51", longitude: "13.45" } }] },
  };
  it("maps classifications to categories and genres", () => {
    expect(mapTmClassification(FIXTURE_TM.classifications, "x")).toMatchObject({ category: "techno", genres: ["techno"] });
    expect(mapTmClassification([{ segment: { name: "Music" }, genre: { name: "Rock" } }], "Summer Rock Festival").category).toBe("festival");
    expect(mapTmClassification([{ segment: { name: "Music" }, genre: { name: "Hip-Hop/Rap" } }], "x")).toMatchObject({ category: "concert", genres: ["hip-hop"] });
    expect(mapTmClassification([{ segment: { name: "Sports" } }], "x").category).toBe("sports");
    expect(mapTmClassification([{ segment: { name: "Arts & Theatre" } }], "x").category).toBe("art");
    expect(mapTmClassification(undefined, "x").category).toBe("other");
  });
  it("normalizes an event with ticket URL, prices, venue and image", () => {
    const e = normalizeTmEvent(FIXTURE_TM, "berlin-de")!;
    expect(e.ticketUrl).toBe(FIXTURE_TM.url);
    expect(e.startsAt.toISOString()).toBe("2027-05-01T20:00:00.000Z");
    expect([e.priceMinCents, e.priceMaxCents, e.currency]).toEqual([2500, 4050, "EUR"]);
    expect(e.imageUrl).toBe("https://img.example/wide.jpg");
    expect([e.lat, e.lng, e.venueName]).toEqual([52.51, 13.45, "Fixture Club"]);
    expect(normalizedSchema.safeParse(e).success).toBe(true);
    expect(normalizeTmEvent({ ...FIXTURE_TM, dates: { ...FIXTURE_TM.dates, status: { code: "cancelled" } } })).toBeNull();
    const local = normalizeTmEvent({ ...FIXTURE_TM, dates: { start: { localDate: "2027-05-01", localTime: "22:00:00" }, timezone: "Europe/Berlin" } })!;
    expect(local.startsAt.toISOString()).toBe("2027-05-01T20:00:00.000Z");
  });
});

describe("Paris and Wikidata mapping", () => {
  it("maps Que faire à Paris tags and records", () => {
    expect(mapQfapTags("Concert;Musique")).toBe("concert");
    expect(mapQfapTags("Atelier;Danse;Festival")).toBe("cultural-festival");
    expect(mapQfapTags("Expo")).toBe("art");
    const e = normalizeQfap({ id: "1", title: "Fixture expo", date_start: "2027-02-05T00:00:00+00:00", date_end: "2027-02-06T23:59:59+00:00", lat_lon: { lat: 48.86, lon: 2.29 }, price_type: "gratuit", qfap_tags: "Expo" }, "paris-fr")!;
    expect(e.isFree).toBe(true);
    expect(normalizedSchema.safeParse(e).success).toBe(true);
  });
  it("maps a SPARQL binding to an enrichment record", () => {
    expect(normalizeWikidata({ item: { value: "http://www.wikidata.org/entity/Q64" }, gn: { value: "2950159" }, pop: { value: "3755251" } }, true)).toEqual({ kind: "CITY", externalId: "2950159", enrichOnly: true, geonamesId: 2950159, wikidataId: "Q64", population: 3755251 });
    expect(normalizeWikidata({ item: { value: "x" }, gn: { value: "1" } }, true)).toBeNull();
  });
});

describe("content hash and incremental logic", () => {
  it("is stable across key order and sensitive to content", () => {
    const a = { b: 1, a: [1, 2], d: new Date("2027-01-01T00:00:00Z"), u: undefined };
    expect(contentHash(a)).toBe(contentHash({ a: [1, 2], d: new Date("2027-01-01T00:00:00Z"), b: 1 }));
    expect(contentHash(a)).not.toBe(contentHash({ ...a, b: 2 }));
  });
  it("classifies created / updated / unchanged", () => {
    expect(classifyChange(null, "h1")).toBe("created");
    expect(classifyChange("h1", "h1")).toBe("unchanged");
    expect(classifyChange("h1", "h2")).toBe("updated");
    expect(classifyChange("h1", "h1", true)).toBe("created");
  });
});

describe("fuzzy duplicate scoring", () => {
  it("computes pg_trgm-like similarity", () => {
    expect(similarity("Berghain", "Berghain")).toBe(1);
    expect(similarity("Café Fixture", "Cafe Fixture")).toBe(1);
    expect(similarity("The Fixture Pub", "Fixture Pub")).toBeGreaterThan(0.6);
    expect(similarity("Fixture Bar", "Completely Different")).toBeLessThan(0.2);
  });
  it("scores venues by name and distance (cut-off 150 m)", () => {
    expect(venueDuplicateScore(1, 0)).toBe(1);
    expect(venueDuplicateScore(0.9, 40)).toBeGreaterThanOrEqual(CANDIDATE_THRESHOLD);
    expect(venueDuplicateScore(0.9, 151)).toBe(0);
    expect(venueDuplicateScore(0.3, 5)).toBe(0);
  });
  it("scores events by title, ±30 min window and venue", () => {
    expect(eventDuplicateScore(1, 0, true)).toBe(1);
    expect(eventDuplicateScore(0.8, 10, false)).toBeGreaterThanOrEqual(CANDIDATE_THRESHOLD);
    expect(eventDuplicateScore(0.9, 31, true)).toBe(0);
    expect(eventDuplicateScore(0.4, 0, true)).toBe(0);
  });
});

describe("API key encryption", () => {
  const secret = "fixture-secret-for-tests-only-123";
  it("round-trips with AES-256-GCM and random IVs", () => {
    const a = encryptSecret("tm-key-FIXTURE", secret), b = encryptSecret("tm-key-FIXTURE", secret);
    expect(a).not.toBe(b);
    expect(a).not.toContain("tm-key-FIXTURE");
    expect(decryptSecret(a, secret)).toBe("tm-key-FIXTURE");
  });
  it("rejects a wrong secret, tampering, and a missing secret", () => {
    const a = encryptSecret("k-FIXTURE-123", secret);
    expect(() => decryptSecret(a, "another-secret-of-length")).toThrow();
    const parts = a.split(":");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join(":"), secret)).toThrow();
    expect(() => encryptSecret("x", "")).toThrow(/DATA_SOURCE_SECRET/);
  });
});

describe("helpers", () => {
  it("honours Retry-After and backs off exponentially", () => {
    expect(retryDelayMs(0, "3")).toBe(3000);
    expect(retryDelayMs(2, null)).toBeGreaterThanOrEqual(4000);
  });
  it("cleans rich text", () => {
    expect(cleanRichText("<p>Hello&nbsp;<strong>world</strong></p><ul><li>One</li></ul><script>x()</script>")).toBe("Hello world\n• One");
  });
});
