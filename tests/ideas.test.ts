import { describe, expect, it } from "vitest";
import {
  buildIdeas, EXCLUDED_CATEGORIES, filterIdeas, ideaCityStats, IDEAS, isAfterWork, MIN_IDEA_EVENTS, MIN_IDEAS, planHref, priceLabel, shownListings, SHOWN_LISTINGS,
  type IdeaEvent, type IdeaVenue, type IdeaWindows,
} from "@/lib/ideas";
import { EVENT_CATEGORIES } from "@/lib/discovery/taxonomy";

// Wednesday 6 January 2027, 12:00 UTC.
const w: IdeaWindows = {
  now: new Date("2027-01-06T12:00:00Z"),
  todayEnd: new Date("2027-01-07T00:00:00Z"),
  weekendStart: new Date("2027-01-08T17:00:00Z"),
  weekendEnd: new Date("2027-01-11T00:00:00Z"),
};
let n = 0;
const ev = (o: Partial<IdeaEvent> = {}): IdeaEvent => ({
  id: `e${++n}`, slug: `s${n}`, title: "Show", category: "concert", startsAt: new Date("2027-01-06T19:30:00Z"), endsAt: null,
  timezone: "UTC", place: "Hall", isFree: false, priceMinCents: null, currency: "EUR", ...o,
});
const venue = (o: Partial<IdeaVenue> = {}): IdeaVenue => ({ id: `v${++n}`, slug: `vs${n}`, name: "Place", category: "CAFE", address: "Street 1", priceLevel: null, ...o });

describe("idea catalogue", () => {
  it("uses unique ids, real event categories and same-site browse links", () => {
    expect(new Set(IDEAS.map((i) => i.id)).size).toBe(IDEAS.length);
    const known = new Set<string>(EVENT_CATEGORIES.map(([slug]) => slug));
    for (const i of IDEAS) {
      for (const c of i.eventCategories ?? []) {
        expect(known.has(c), c).toBe(true);
        expect(EXCLUDED_CATEGORIES).not.toContain(c);
      }
      expect(i.browse).toMatch(/^\/(events|venues|nightlife)(\?|$)/);
    }
  });
});

describe("buildIdeas", () => {
  it("only returns ideas that have a real listing", () => {
    expect(buildIdeas([], [], w)).toEqual([]);
    const ideas = buildIdeas([ev({ startsAt: new Date("2027-01-09T22:00:00Z") })], [venue()], w);
    expect(ideas.map((i) => i.id).sort()).toEqual(["coffee", "live-music"]);
    expect(ideas.every((i) => i.listings.length > 0)).toBe(true);
  });
  it("never uses adult, private or children's categories, not even through a fact-based idea", () => {
    const events = EXCLUDED_CATEGORIES.map((category) => ev({ category, isFree: true }));
    expect(buildIdeas(events, [], w)).toEqual([]);
  });
  it("needs a matching title for a comedy night", () => {
    const at = { category: "theatre", startsAt: new Date("2027-01-09T22:00:00Z") };
    expect(buildIdeas([ev({ ...at, title: "Hamlet" })], [], w).map((i) => i.id)).toEqual(["stage"]);
    expect(buildIdeas([ev({ ...at, title: "Stand-Up Open Mic" })], [], w).map((i) => i.id)).toContain("comedy");
  });
  it("shows at most a few listings and keeps room for one place", () => {
    const i = buildIdeas([ev(), ev(), ev(), ev()], [venue({ category: "MUSIC_VENUE" })], w).find((x) => x.id === "live-music")!;
    const shown = shownListings(i);
    expect(shown).toHaveLength(SHOWN_LISTINGS);
    expect(shown.filter((l) => l.type === "venue")).toHaveLength(1);
  });
});

describe("filters", () => {
  const weekendLate = ev({ title: "Late", startsAt: new Date("2027-01-09T22:00:00Z"), priceMinCents: 4000 });
  const tonightFree = ev({ title: "Tonight", isFree: true });
  const ideas = buildIdeas([tonightFree, weekendLate], [venue()], w);
  const titles = (mood: Parameters<typeof filterIdeas>[1], when?: Parameters<typeof filterIdeas>[2]) =>
    new Set(filterIdeas(ideas, mood, when).flatMap((i) => i.listings.map((l) => l.title)));
  it("filters by day; places stay because they are not tied to a date", () => {
    expect(titles(null, "today")).toEqual(new Set(["Tonight", "Place"]));
    expect(titles(null, "weekend")).toEqual(new Set(["Late", "Place"]));
  });
  it("cheap means a known low price, never an unknown one", () => {
    expect(titles("cheap")).toEqual(new Set(["Tonight"]));
    expect(filterIdeas(buildIdeas([ev()], [], w), "cheap")).toEqual([]);
  });
  it("after work is a weekday from 17:00 in the event's own time zone", () => {
    expect(isAfterWork(new Date("2027-01-06T16:30:00Z"), "Europe/Berlin")).toBe(true);
    expect(isAfterWork(new Date("2027-01-06T16:30:00Z"), "Europe/London")).toBe(false);
    expect(isAfterWork(new Date("2027-01-09T18:00:00Z"), "UTC")).toBe(false);
  });
});

describe("price labels and plan links", () => {
  it("never guesses a price", () => {
    expect(priceLabel({ isFree: false, priceMinCents: null, currency: "EUR" })).toBe("");
    expect(priceLabel({ isFree: false, priceMinCents: 0, currency: "EUR" })).toBe("");
    expect(priceLabel({ isFree: true, priceMinCents: null, currency: "EUR" })).toBe("Free");
    expect(priceLabel({ isFree: false, priceMinCents: 1250, currency: "EUR" })).toBe("From €12.50");
  });
  it("prefills the outing form with the event, or the place and the city", () => {
    const [a] = buildIdeas([ev({ id: "ev1" })], [], w);
    expect(planHref(a, a.listings[0], "berlin-de")).toBe("/go-together/new?event=ev1");
    const [c] = buildIdeas([], [venue({ slug: "cafe-x" })], w);
    const u = new URL(planHref(c, c.listings[0], "berlin-de"), "https://x.test");
    expect(u.searchParams.get("venue")).toBe("cafe-x");
    expect(u.searchParams.get("city")).toBe("berlin-de");
    expect(u.searchParams.get("title")).toBe(c.title);
  });
});

describe("which cities get an indexable page", () => {
  it("needs enough events and enough different ideas", () => {
    const rich = { events: { concert: 3, art: 1, film: 1, theatre: 1 }, free: 1, venues: { CAFE: 2, BAR: 1 } };
    expect(ideaCityStats(rich)).toMatchObject({ ready: true, events: 6 });
    expect(ideaCityStats(rich).ideas).toBeGreaterThanOrEqual(MIN_IDEAS);
    expect(ideaCityStats({ events: { concert: MIN_IDEA_EVENTS * 10 }, free: 0, venues: {} }).ready).toBe(false); // one kind only
    expect(ideaCityStats({ events: { concert: 2 }, free: 0, venues: { CAFE: 9, BAR: 9, RESTAURANT: 9, NIGHTCLUB: 9, ROOFTOP_BAR: 9 } }).ready).toBe(false); // too few events
    expect(ideaCityStats({ events: { adult: 50 }, free: 0, venues: {} }).events).toBe(0);
  });
});
