import { describe, it, expect } from "vitest";
import { cleanQuery, parseTypes, velocityScore, categoryWeights, adultAllowed, SEARCH_TYPES } from "@/lib/discovery/handlers/search";
import { normalizeCitySlug, foldTranslit, splitCitySlug, CITY_SLUG_ALIASES } from "@/lib/discovery/city-aliases";
import { markPreview, isExplicit, displayPreview, assertNotMonetizable, explicitVisible, EXPLICIT_MARK } from "@/lib/discovery/adult-content";

describe("search helpers", () => {
  it("cleans queries and strips LIKE wildcards", () => {
    expect(cleanQuery("  techno   night ")).toBe("techno night");
    expect(cleanQuery("a")).toBe("");
    expect(cleanQuery("%_")).toBe("");
    expect(cleanQuery("50%_off")).toBe("50 off");
    expect(cleanQuery(undefined)).toBe("");
  });
  it("parses result types", () => {
    expect(parseTypes(undefined)).toEqual([...SEARCH_TYPES]);
    expect(parseTypes("all")).toEqual([...SEARCH_TYPES]);
    expect(parseTypes("events,people")).toEqual(["events", "people"]);
    expect(parseTypes("bogus")).toEqual([...SEARCH_TYPES]);
  });
  it("ranks recent and GOING RSVPs higher", () => {
    const fresh = velocityScore([{ status: "GOING", ageHours: 1 }]);
    const old = velocityScore([{ status: "GOING", ageHours: 150 }]);
    const interested = velocityScore([{ status: "INTERESTED", ageHours: 1 }]);
    expect(fresh).toBeGreaterThan(old);
    expect(fresh).toBeGreaterThan(interested);
    expect(velocityScore([])).toBe(0);
  });
  it("weights categories and drops adult unless allowed", () => {
    const s = [
      { category: "techno", kind: "going" as const },
      { category: "ai", kind: "interested" as const },
      { category: "ai", kind: "saved" as const },
      { category: "adult", kind: "going" as const },
    ];
    expect(categoryWeights(s, false)).toEqual([["techno", 3], ["ai", 3]]);
    expect(categoryWeights(s, true).map(([c]) => c)).toContain("adult");
  });
  it("allows 18+ only for signed-in viewers who opt in", () => {
    const url = new URL("http://x/api/search?adult=1");
    expect(adultAllowed({ url, user: null })).toBe(false);
    expect(adultAllowed({ url, user: { id: "u" } as never })).toBe(true);
    expect(adultAllowed({ url: new URL("http://x/api/search"), user: { id: "u" } as never })).toBe(false);
  });
});

describe("city slug aliases", () => {
  it("normalizes to ASCII", () => {
    expect(normalizeCitySlug("Zürich-CH")).toBe("zurich-ch");
    expect(normalizeCitySlug("k%C3%B6ln-de")).toBe("koln-de");
    expect(normalizeCitySlug("São-Paulo-br")).toBe("sao-paulo-br");
  });
  it("folds German transliterations", () => {
    expect(foldTranslit("zuerich")).toBe(foldTranslit("zurich"));
    expect(foldTranslit("koeln")).toBe("koln");
    expect(foldTranslit("duesseldorf")).toBe("dusseldorf");
  });
  it("splits country codes", () => {
    expect(splitCitySlug("frankfurt-am-main-de")).toEqual({ name: "frankfurt-am-main", country: "DE" });
    expect(splitCitySlug("berlin")).toEqual({ name: "berlin", country: null });
  });
  it("aliases are ASCII slugs ending in a country code", () => {
    for (const [k, v] of Object.entries(CITY_SLUG_ALIASES)) {
      expect(k).toMatch(/^[a-z0-9-]+-[a-z]{2}$/);
      expect(v).toMatch(/^[a-z0-9-]+-[a-z]{2}$/);
      expect(k.slice(-2)).toBe(v.slice(-2));
    }
  });
});

describe("18+ creator posts", () => {
  it("marks previews server-side and ignores user-typed markers", () => {
    expect(markPreview("hello", true)).toBe(`${EXPLICIT_MARK} hello`);
    expect(markPreview(`${EXPLICIT_MARK} ${EXPLICIT_MARK} hello`, true)).toBe(`${EXPLICIT_MARK} hello`);
    expect(markPreview(`${EXPLICIT_MARK} hello`, false)).toBe("hello");
    expect(isExplicit({ preview: markPreview("x", true) })).toBe(true);
    expect(isExplicit({ preview: "x" })).toBe(false);
    expect(displayPreview(`${EXPLICIT_MARK} hi`)).toBe("hi");
  });
  it("never allows monetization of explicit posts", () => {
    expect(() => assertNotMonetizable(true, { ppvPriceCents: 500 })).toThrow(/pay-per-view/);
    expect(() => assertNotMonetizable(true, { tierId: "t1" })).toThrow(/tier/);
    expect(() => assertNotMonetizable(true, { visibility: "SUBSCRIBERS" })).not.toThrow(); // owner allows subscribers-only 18+
    expect(() => assertNotMonetizable(true, { tip: true })).toThrow(/tips/);
    expect(() => assertNotMonetizable(true, { ppvPriceCents: null, tierId: null, visibility: "PUBLIC" })).not.toThrow();
    expect(() => assertNotMonetizable(false, { ppvPriceCents: 500, tierId: "t" })).not.toThrow();
  });
  it("age-gates explicit posts", () => {
    const post = { authorId: "a" };
    expect(explicitVisible(post, null, true)).toBe(false);
    expect(explicitVisible(post, { id: "b", role: "SUBSCRIBER" }, false)).toBe(false);
    expect(explicitVisible(post, { id: "b", role: "SUBSCRIBER" }, true)).toBe(true);
    expect(explicitVisible(post, { id: "a", role: "CREATOR" }, false)).toBe(true);
    expect(explicitVisible(post, { id: "z", role: "ADMIN" }, false)).toBe(true);
  });
});
