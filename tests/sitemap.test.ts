import { describe, expect, it } from "vitest";
import { parseSitemapFile, sitemapIndexXml, urlsetXml, upcomingPublicEventWhere } from "@/lib/sitemap";
import { breadcrumbJsonLd, jsonLd } from "@/lib/seo";

describe("sitemap", () => {
  it("parses chunked and legacy file names", () => {
    expect(parseSitemapFile("events-2.xml")).toEqual({ section: "events", chunk: 2 });
    expect(parseSitemapFile("venues.xml")).toEqual({ section: "venues", chunk: 0 });
    expect(parseSitemapFile("users-0.xml")).toBeNull();
    expect(parseSitemapFile("../etc")).toBeNull();
  });
  it("escapes URLs and emits lastmod", () => {
    const xml = urlsetXml([{ loc: "/events/a&b", lastmod: new Date("2026-12-01T00:00:00Z") }]);
    expect(xml).toContain("/events/a&amp;b</loc><lastmod>2026-12-01T00:00:00.000Z</lastmod>");
    const idx = sitemapIndexXml([
      { name: "events-0", lastmod: new Date("2026-12-02T00:00:00Z") },
      { name: "pages-0", lastmod: null },
    ]);
    expect(idx).toContain("/sitemaps/sitemap/events-0.xml</loc><lastmod>2026-12-02T00:00:00.000Z");
    expect(idx).toContain("/sitemaps/sitemap/pages-0.xml</loc></sitemap>");
  });
  it("only lists events that have not ended", () => {
    const now = new Date("2026-12-04T00:00:00Z");
    expect(upcomingPublicEventWhere(now)).toMatchObject({
      visibility: "PUBLIC", status: "PUBLISHED", description: { not: "" }, isAdult: false,
      OR: [{ endsAt: null, startsAt: { gt: now } }, { endsAt: { gt: now } }],
    });
  });
});

describe("JSON-LD", () => {
  it("builds breadcrumbs from home and escapes script-closing text", () => {
    const b = breadcrumbJsonLd([["Cities", "/cities"]]);
    expect(b.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    expect(jsonLd({ x: "</script>" })).not.toContain("</script>");
  });
});
