import { describe, expect, it } from "vitest";
import { isKnownDiscoveryPath } from "@/lib/discovery/known-paths";

const ok = (p: string) => isKnownDiscoveryPath(p.split("/").filter(Boolean));

describe("isKnownDiscoveryPath (CODE-012 soft 404s)", () => {
  it("accepts the pages each module renders", () => {
    for (const p of [
      "/discover", "/discover/search", "/cities", "/cities/berlin-de", "/events", "/events/new", "/events/tickets",
      "/events/calendar", "/events/some-party", "/events/some-party/manage", "/events/some-party/check-in",
      "/nightlife", "/nightlife/clubs", "/nightlife/clubs/berghain", "/venues", "/venues/new", "/venues/favorites",
      "/venues/berghain", "/organizers", "/organizers/x", "/organizers/x/dashboard", "/artists", "/artists/dj",
    ])
      expect(ok(p), p).toBe(true);
  });
  it("rejects unknown sub-paths", () => {
    for (const p of [
      "/discover/foo", "/discover/search/x", "/cities/berlin/x", "/events/x/y", "/events/x/manage/z", "/nightlife/foo",
      "/nightlife/clubs/a/b", "/venues/a/b", "/artists/a/b", "/organizers/a/b",
    ])
      expect(ok(p), p).toBe(false);
  });
  it("leaves modules it does not govern alone", () => {
    expect(ok("/communities/x/y")).toBe(true);
    expect(ok("/videos/x")).toBe(true);
  });
});
