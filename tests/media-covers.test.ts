import { describe, expect, it } from "vitest";
import { COVER_CATEGORIES, COVER_SLOTS, PHOTO_POOL, aiCoverPath, communityCover, coverAlt, coverFor, eventCover, eventCoverCategory, hash32, photoCoverPath, readCredit, venueCover, venueCoverCategory, wideCover } from "@/lib/media/covers";
import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import { COVER_COLOURS, fallbackCover } from "@/lib/media/fallback-cover";
import { freeLicence } from "@/lib/media/commons";
import { categoryPrompt, cityPrompt } from "@/lib/media/ai-cover-gen";

describe("media covers", () => {
  it("hash is stable and spreads items over the slots", () => {
    expect(hash32("abc")).toBe(hash32("abc"));
    const slots = new Set(Array.from({ length: 200 }, (_, i) => hash32(`event-${i}`) % COVER_SLOTS));
    expect(slots.size).toBeGreaterThan(COVER_SLOTS * 0.8);
  });
  it("keeps real photos and falls back to the AI library", () => {
    expect(coverFor("https://img.example/x.jpg", "concerts", "s")).toEqual({ src: "https://img.example/x.jpg", ai: false });
    expect(coverFor("", "concerts", "s")).toEqual({ src: photoCoverPath("concerts", "s"), ai: true });
    expect(coverFor("", "tech", "s")).toEqual({ src: aiCoverPath("tech", "s"), ai: true });
    expect(eventCover({ imageUrl: "", category: "concert", slug: "a" }).src).toMatch(/^\/photos\/[a-z-]+-960\.avif$/);
    expect(venueCover({ imageUrl: "", category: "CAFE", slug: "b" }).src).toMatch(/^\/covers\/cafes\//);
  });
  it("maps categories with title hints", () => {
    expect(eventCoverCategory("theatre", "Stand-up comedy night")).toBe("comedy");
    expect(eventCoverCategory("other", "Weihnachtsmarkt am Dom")).toBe("markets");
    expect(eventCoverCategory("other", "Something")).toBe("community");
    expect(venueCoverCategory("PUB")).toBe("bars");
  });
  it("official communities use their city's cover", () => {
    expect(communityCover({ slug: "x", category: "SOCIAL", city: { slug: "berlin-de" } }, true).src).toMatch(/^\/covers\/city\/berlin-de\//);
    expect(communityCover({ slug: "x", category: "STARTUP" }).src).toMatch(/^\/covers\/tech\//);
  });
  it("accepts only free licences that allow commercial reuse", () => {
    for (const ok of ["CC BY-SA 4.0", "CC BY 2.0", "CC0", "Public domain"]) expect(freeLicence(ok)).toBe(true);
    for (const no of ["CC BY-NC-SA 4.0", "CC BY-ND 3.0", "Fair use", ""]) expect(freeLicence(no)).toBe(false);
  });
  it("credits are sanitised", () => {
    expect(readCredit({ provider: "none" })).toBeNull();
    expect(readCredit({ author: "A", license: "CC BY 4.0" })?.license).toBe("CC BY 4.0");
  });
  it("prompts never ask for text or real faces", () => {
    expect(categoryPrompt("concerts", 0)).toMatch(/no text/);
    expect(cityPrompt("Berlin", "Germany", 0)).toMatch(/not a photograph/);
  });
});

describe("drawn stand-in covers", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it("draws every category, the same way each time", () => {
    const drawn = COVER_CATEGORIES.map((c) => fallbackCover(`${c}/3`));
    expect(new Set(drawn).size).toBe(COVER_CATEGORIES.length);
    for (const svg of drawn) {
      expect(svg).not.toMatch(/undefined|NaN/);
      expect((svg.match(/<(path|circle|rect|ellipse)/g) ?? []).length).toBeGreaterThan(8);
    }
    expect(fallbackCover("city/berlin-de/1")).toBe(fallbackCover("city/berlin-de/1"));
  });
  it("keeps the whole scene in a wide banner", () => {
    const wide = fallbackCover("sports/2", true);
    expect(wide).toContain('viewBox="-120 0 400 90"');
    expect(wide).not.toMatch(/undefined|NaN/);
    expect(wideCover("/covers/sports/2.webp")).toBe("/covers/sports/2.webp?wide=1");
    expect(wideCover("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
  });
  it("varies between items of one category", () => {
    expect(new Set(Array.from({ length: 12 }, (_, i) => fallbackCover(`concerts/${i}`))).size).toBeGreaterThan(8);
  });
  it("keeps white titles readable on every background", () => {
    for (const c of COVER_COLOURS) expect(1.05 / (luminance(c) + 0.05), c).toBeGreaterThanOrEqual(4.5);
  });
});

describe("event stand-in artwork", () => {
  it("always labels a stand-in photo, so it cannot pass for the real event", () => {
    const cover = eventCover({ imageUrl: "", category: "concert", slug: "a" });
    expect(cover).toEqual({ src: expect.stringMatching(/^\/photos\/[a-z-]+-960\.avif$/), ai: true });
    const card = (props: object) => renderToStaticMarkup(createElement(RemoteImg, { sizes: "360px", width: 640, height: 360, ...props } as never));
    expect(card({ src: cover.src })).toContain("Symbol picture");
    expect(card({ src: "https://img.example/own.jpg" })).not.toContain("Symbol picture");
    expect(coverAlt(cover, "Night")).toBe("Symbol picture: Night");
    expect(renderToStaticMarkup(createElement(CoverCredit, { ai: cover.ai }))).toContain("Symbol picture");
  });
  it("has a file for every stand-in photo", () => {
    for (const name of Object.values(PHOTO_POOL).flat()) expect(existsSync(`public/photos/${name}-960.avif`), name).toBe(true);
  });
  it("draws artwork where no photo fits, and keeps an event's own image", () => {
    expect(eventCover({ imageUrl: "https://img.example/own.jpg", slug: "a" })).toEqual({ src: "https://img.example/own.jpg", ai: false });
    expect(wideCover(eventCover({ slug: "a" }).src)).toMatch(/\?art=1&wide=1$/);
  });
  it("serves drawn artwork without people for every category", async () => {
    const { GET } = await import("@/app/covers/[...key]/route");
    for (const c of COVER_CATEGORIES) {
      const res = await GET(new Request(`http://localhost/covers/${c}/1.webp?art=1`), { params: Promise.resolve({ key: [c, "1.webp"] }) });
      expect(res.headers.get("content-type")).toBe("image/svg+xml");
      // person() draws a head circle with r="9" inside a translated group.
      expect(await res.text(), c).not.toMatch(/<g transform="translate\([^)]*\)"><path d="M-13 26/);
    }
  });
});
