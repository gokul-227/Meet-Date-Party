// Matcher tests for Event → Venue linking. All venues/events below are HANDCRAFTED FIXTURES.
import { describe, expect, it } from "vitest";
import { chooseVenueMatch, normalizeAddress, normalizeVenueName, planLink, usableName, venueCategoryFor, type VenueCandidate } from "@/lib/aggregation/venue-link";
import { normalizedSchema } from "@/lib/aggregation/types";

const VENUES: VenueCandidate[] = [
  { id: "v-berghain", name: "Berghain", address: "Am Wriezener Bahnhof, 10243 Berlin", lat: 52.5111, lng: 13.4433 },
  { id: "v-cafe", name: "Café Müller & Söhne", address: "Example Straße 1, Berlin", lat: 52.5, lng: 13.4 },
  { id: "v-cafe-far", name: "Cafe Muller and Sohne", address: "Other Weg 9, Berlin", lat: 52.55, lng: 13.3 },
  { id: "v-astra", name: "The Astra Kulturhaus", address: "Revaler Str. 99, Berlin", lat: 52.5069, lng: 13.4544 },
];
const ev = (o: Partial<Parameters<typeof planLink>[0]>) => ({ venueName: "", address: "", lat: null, lng: null, ...o });

describe("normalization", () => {
  it("folds accents, punctuation, ampersand and leading article", () => {
    expect(normalizeVenueName("  Café Müller & Söhne! ")).toBe("cafe muller and sohne");
    expect(normalizeVenueName("The Astra-Kulturhaus")).toBe("astra kulturhaus");
    expect(normalizeAddress("Example Straße 1")).toBe(normalizeAddress("example strasse 1"));
  });
  it("rejects empty and placeholder names", () => {
    expect(usableName("")).toBe("no-venue-name");
    expect(usableName("Online")).toBe("placeholder-name");
    expect(usableName("TBA")).toBe("placeholder-name");
    expect(usableName("Berghain")).toBeNull();
  });
});

describe("chooseVenueMatch", () => {
  it("matches same normalized name within 150 m", () => {
    expect(chooseVenueMatch(ev({ venueName: "BERGHAIN", lat: 52.5115, lng: 13.4435 }), VENUES)).toEqual({ venueId: "v-berghain", reason: "geo" });
  });
  it("does not match same name beyond 150 m without address", () => {
    expect(chooseVenueMatch(ev({ venueName: "Berghain", lat: 52.52, lng: 13.4433 }), VENUES)).toBeNull();
  });
  it("picks the nearest of several same-name venues", () => {
    expect(chooseVenueMatch(ev({ venueName: "cafe muller and sohne", lat: 52.5003, lng: 13.4001 }), VENUES)?.venueId).toBe("v-cafe");
  });
  it("matches name + address when there are no coordinates", () => {
    expect(chooseVenueMatch(ev({ venueName: "Astra Kulturhaus", address: "Revaler Strasse 99, Berlin" }), VENUES)).toEqual({ venueId: "v-astra", reason: "address" });
  });
  it("matches name + exact normalized address", () => {
    expect(chooseVenueMatch(ev({ venueName: "Astra Kulturhaus", address: "revaler str 99 berlin" }), VENUES)).toEqual({ venueId: "v-astra", reason: "address" });
  });
  it("never matches on a different name even at the same point", () => {
    expect(chooseVenueMatch(ev({ venueName: "Panorama Bar", lat: 52.5111, lng: 13.4433 }), VENUES)).toBeNull();
  });
});

describe("planLink", () => {
  it("creates when name + coordinates and no match", () => {
    expect(planLink(ev({ venueName: "New Club", lat: 52.4, lng: 13.3 }), VENUES)).toEqual({ kind: "create" });
  });
  it("leaves address-only unmatched events unlinked (Venue needs coordinates)", () => {
    expect(planLink(ev({ venueName: "New Club", address: "Somewhere 1" }), VENUES)).toEqual({ kind: "unlinked", reason: "no-coordinates" });
  });
  it("treats 0,0 as missing coordinates", () => {
    expect(planLink(ev({ venueName: "New Club", lat: 0, lng: 0 }), VENUES)).toEqual({ kind: "unlinked", reason: "no-coordinates" });
  });
  it("skips placeholders before matching", () => {
    expect(planLink(ev({ venueName: "Online", lat: 52.5, lng: 13.4 }), VENUES)).toEqual({ kind: "unlinked", reason: "placeholder-name" });
  });
  it("maps event categories to venue categories", () => {
    expect(venueCategoryFor("concert")).toBe("MUSIC_VENUE");
    expect(venueCategoryFor("networking")).toBe("EVENT_SPACE");
  });
});

it("normalized event schema accepts an optional venueExternalId", () => {
  const base = {
    kind: "EVENT", externalId: "x", title: "t", description: "", category: "concert", genres: [], tags: [], startsAt: new Date(), endsAt: null,
    venueName: "v", address: "", lat: null, lng: null, priceMinCents: null, priceMaxCents: null, isFree: false, ticketUrl: "", externalUrl: "",
    imageUrl: "", recurrence: "", isAdult: false,
  };
  expect(normalizedSchema.safeParse(base).success).toBe(true);
  expect(normalizedSchema.safeParse({ ...base, venueExternalId: "KovZ1" }).success).toBe(true);
});
