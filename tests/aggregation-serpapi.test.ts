// SerpApi Google Events connector: normalize() against a HANDCRAFTED fixture (no network, no real records).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeGeEvent, parseGeDate, type GeEvent } from "@/lib/aggregation/connectors/serpapi-google-events";
import { CONNECTORS, SEED_SOURCES } from "@/lib/aggregation/registry";
import { normalizedSchema } from "@/lib/aggregation/types";

const rows = JSON.parse(readFileSync(join(__dirname, "fixtures/aggregation-serpapi/google-events.json"), "utf8")).events_results as GeEvent[];
const now = new Date("2026-12-04T12:00:00Z");
const opts = { citySlug: "berlin-de", timezone: "Europe/Berlin", now };

describe("serpapi-google-events", () => {
  it("normalizes an event with venue, ticket link and local time", () => {
    const r = normalizeGeEvent(rows[0]!, opts)!;
    expect(normalizedSchema.safeParse(r).success).toBe(true);
    expect(r.title).toBe("Jazz Night at Example Hall");
    expect(r.startsAt.toISOString()).toBe("2026-12-12T19:00:00.000Z");
    expect(r.venueName).toBe("Example Hall");
    expect(r.address).toContain("10115 Berlin");
    expect(r.externalUrl).toBe("https://tickets.example.com/jazz-night");
    expect(r.ticketUrl).toBe("https://tickets.example.com/jazz-night/buy");
    expect(r.imageUrl).toBe("");
    expect(r.category).toBe("concert");
    expect(JSON.stringify(r)).not.toContain("1200");
  });
  it("rolls the year forward and parses minutes", () => {
    const r = normalizeGeEvent(rows[1]!, opts)!;
    expect(r.startsAt.toISOString()).toBe("2027-01-08T17:30:00.000Z");
    expect(r.category).toBe("startup");
  });
  it("drops events without a date and dedups by link+title+date", () => {
    expect(normalizeGeEvent(rows[2]!, opts)).toBeNull();
    expect(normalizeGeEvent(rows[0]!, opts)!.externalId).toBe(normalizeGeEvent({ ...rows[0]!, description: "changed" }, opts)!.externalId);
    expect(normalizeGeEvent(rows[0]!, opts)!.externalId).not.toBe(normalizeGeEvent(rows[1]!, opts)!.externalId);
  });
  it("keeps thumbnails only when includeImages", () => {
    expect(normalizeGeEvent(rows[0]!, { ...opts, includeImages: true })!.imageUrl).toBe("https://img.example.com/t.jpg");
  });
  it("parses date-only and AM times", () => {
    expect(parseGeDate("Dec 20", "Sat, Dec 20", now)).toMatchObject({ y: 2026, m: 12, d: 20, hasTime: false });
    expect(parseGeDate("Nov 20", "Fri, Nov 20, 12 AM", now)).toMatchObject({ y: 2026, h: 0 });
    expect(parseGeDate("Oct 1", "Thu, Oct 1, 10 AM", now)).toMatchObject({ y: 2027, h: 10 });
  });
  it("is registered and seeded disabled", () => {
    expect(CONNECTORS["serpapi-google-events"]?.needsApiKey).toBe(true);
    expect(SEED_SOURCES.find((s) => s.key === "serpapi-google-events")?.enabled).toBe(false);
  });
});
