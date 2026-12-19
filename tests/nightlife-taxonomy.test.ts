import { describe, expect, it } from "vitest";
import { qualifiesForNightlife } from "@/lib/discovery/taxonomy";

describe("nightlife event qualification", () => {
  const zone = "Europe/Berlin";
  it("keeps concerts and festivals from 19:00 local", () => {
    expect(qualifiesForNightlife("concert", new Date("2026-12-19T18:00:00Z"), zone)).toBe(true);
    expect(qualifiesForNightlife("festival", new Date("2026-12-19T17:59:00Z"), zone)).toBe(false);
  });
  it("allows daytime events at nightlife venues and excludes family events", () => {
    expect(qualifiesForNightlife("concert", new Date("2026-12-19T12:00:00Z"), zone, "MUSIC_VENUE")).toBe(true);
    expect(qualifiesForNightlife("family", new Date("2026-12-19T21:00:00Z"), zone, "NIGHTCLUB")).toBe(false);
  });
});
