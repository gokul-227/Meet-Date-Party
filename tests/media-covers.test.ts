import { describe, expect, it } from "vitest";
import { COVER_SLOTS, aiCoverPath, communityCover, coverFor, eventCover, eventCoverCategory, hash32, readCredit, venueCover, venueCoverCategory } from "@/lib/media/covers";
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
    expect(coverFor("", "concerts", "s")).toEqual({ src: aiCoverPath("concerts", "s"), ai: true });
    expect(eventCover({ imageUrl: "", category: "concert", slug: "a" }).src).toMatch(/^\/covers\/concerts\/\d+\.webp$/);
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
