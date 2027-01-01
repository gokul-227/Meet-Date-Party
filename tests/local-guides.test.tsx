// City guides in French, German and Spanish: addresses, words, which city gets which language, and the page itself.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { INDEX_MIN_ITEMS, TONIGHT, TOPICS, WEEKEND } from "@/lib/things-to-do";
import { LANGS, TEXT, cityLang, guideLanguages, inCity, localHref, topicFromLocal } from "@/lib/things-to-do-local";
import { isPublicCacheablePath } from "@/lib/edge-cache";

const city = { id: "c1", slug: "nantes-fr", name: "Nantes", countryCode: "FR", timezone: "Europe/Paris", lat: 47, lng: -1, imageUrl: "", imageCredit: null, country: { name: "France" } };
const state = vi.hoisted(() => ({ total: 12 }));
const start = new Date(Date.now() + 2 * 3600_000);
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("404"); },
  permanentRedirect: (to: string) => { throw new Error("308 " + to); },
}));
vi.mock("@/components/auth-gate", () => ({ JoinCard: () => null }));
vi.mock("@/app/things-to-do/guide-link", async () => ({ default: (await import("next/link")).default }));
vi.mock("@/lib/ideas-server", () => ({ ideaCityMap: async () => new Map() }));
vi.mock("@/lib/things-to-do-server", async (original) => ({
  ...(await original<typeof import("@/lib/things-to-do-server")>()),
  loadLandingCity: async (s: string) => (s === "nantes-fr" || s === "nantes" ? city : s === "berlin-de" ? { ...city, slug: s, name: "Berlin", countryCode: "DE" } : null),
  loadLandingEvents: async () => [{ slug: "jazz", title: "Jazz au port", category: "concert", startsAt: start, endsAt: null, timezone: "Europe/Paris", venueName: "Le Port", imageUrl: "", isFree: true, venue: null }],
  landingCounts: async () => new Map([["nantes-fr", { slug: "nantes-fr", name: "Nantes", countryCode: "FR", week: state.total, today: state.total, weekend: state.total, topics: { concerts: state.total }, topicsToday: {}, topicsWeekend: {}, updatedAt: start }]]),
  neighbourCities: async () => [],
}));
const { LocalGuide, LocalHub, localMetadata } = await import("@/app/local-guides/view");

beforeEach(() => { state.total = 12; });

describe("words and addresses", () => {
  it("translates every topic, and finds it again from its address", () => {
    for (const lang of LANGS) {
      const slugs = [TONIGHT, WEEKEND, ...TOPICS.map((t) => t.slug)];
      const urls = slugs.map((s) => localHref(lang, "x", s));
      expect(new Set(urls).size).toBe(slugs.length);
      for (const s of slugs) expect(topicFromLocal(lang, localHref(lang, "x", s).split("/").at(-1)!)).toBe(s);
      expect(topicFromLocal(lang, "nope")).toBeUndefined();
      for (const u of urls) expect(u).toMatch(/^[a-z0-9/-]+$/);
    }
  });
  it("gives a city the language spoken there", () => {
    expect(cityLang({ slug: "nantes-fr", countryCode: "FR" })).toBe("fr");
    expect(cityLang({ slug: "vienna-at", countryCode: "AT" })).toBe("de");
    expect(cityLang({ slug: "geneva-ch", countryCode: "CH" })).toBe("fr");
    expect(cityLang({ slug: "helsinki-fi", countryCode: "FI" })).toBeNull();
    expect(guideLanguages({ slug: "helsinki-fi", countryCode: "FI" }, null, "/things-to-do/helsinki-fi")).toBeNull();
  });
  it("uses the right French preposition", () => {
    expect(["Nantes", "Le Mans", "Les Ulis", "La Rochelle"].map((n) => inCity("fr", n))).toEqual(["à Nantes", "au Mans", "aux Ulis", "à La Rochelle"]);
  });
  it("lets search engines and the edge cache use the pages, but nothing else below the language", () => {
    for (const p of ["/fr/sortir", "/fr/sortir/nantes-fr", "/de/veranstaltungen/berlin-de/heute", "/es/que-hacer/madrid-es/gratis"]) expect(isPublicCacheablePath(p)).toBe(true);
    for (const p of ["/fr", "/fr/account", "/de/settings/x"]) expect(isPublicCacheablePath(p)).toBe(false);
  });
});

describe("the page", () => {
  it("is French from title to dates, and linked with the English page", async () => {
    const meta = await localMetadata("fr", { city: "nantes-fr", topic: ["ce-week-end"] });
    expect((meta.title as { absolute: string }).absolute).toMatch(/^Que faire à Nantes ce week-end \?/);
    expect(meta.alternates).toEqual({
      canonical: "/fr/sortir/nantes-fr/ce-week-end",
      languages: { en: "/things-to-do/nantes-fr/this-weekend", fr: "/fr/sortir/nantes-fr/ce-week-end", "x-default": "/things-to-do/nantes-fr/this-weekend" },
    });
    expect(meta.robots).toBeUndefined();
    const html = renderToStaticMarkup(await LocalGuide({ lang: "fr", params: { city: "nantes-fr" } }));
    expect(html).toContain('<div lang="fr">');
    expect(html).toContain("Que faire à Nantes cette semaine ?");
    expect(html).toContain("Une sortie est gratuite.");
    expect(html).toContain('href="/fr/sortir/nantes-fr/concerts"');
    expect(html).not.toMatch(/This week|Today|Nearby/);
  });
  it("stays out of search results with too few events", async () => {
    state.total = INDEX_MIN_ITEMS - 1;
    expect((await localMetadata("fr", { city: "nantes-fr" })).robots).toEqual({ index: false, follow: true });
  });
  it("answers 404 for the wrong language or an unknown topic, and redirects short city names", async () => {
    await expect(localMetadata("fr", { city: "berlin-de" })).rejects.toThrow("404");
    await expect(localMetadata("fr", { city: "nantes-fr", topic: ["concerts", "x"] })).rejects.toThrow("404");
    await expect(localMetadata("fr", { city: "nantes-fr", topic: ["tonight"] })).rejects.toThrow("404");
    await expect(localMetadata("fr", { city: "nantes" })).rejects.toThrow("308 /fr/sortir/nantes-fr");
  });
  it("lists the cities of its language", async () => {
    expect(renderToStaticMarkup(await LocalHub({ lang: "fr" }))).toContain('href="/fr/sortir/nantes-fr"');
    expect(renderToStaticMarkup(await LocalHub({ lang: "es" }))).toContain(TEXT.es.empty);
  });
});
