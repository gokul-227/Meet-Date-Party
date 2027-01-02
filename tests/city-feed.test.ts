// Public city calendars (/calendar/<city>.ics), the "This week in <city>" widget (/embed/<city>), the licence rule
// they share with Event structured data (lib/reuse.ts), and the host first name on shared outing links.
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  cities: [] as { id: string; slug: string; name: string; timezone: string }[],
  events: [] as Record<string, unknown>[],
  sources: [] as { key: string; name: string; attribution: string; license: string }[],
  eventQueries: [] as unknown[],
}));
vi.mock("@/lib/db", () => ({
  db: {
    city: { findUnique: async ({ where }: { where: { slug: string } }) => state.cities.find((c) => c.slug === where.slug) ?? null },
    dataSource: { findMany: async () => state.sources },
    event: {
      findMany: async (args: unknown) => {
        state.eventQueries.push(args);
        return state.events;
      },
    },
  },
}));
// No in-memory caching here, so each test sees its own rows (the cache itself is tested in ttl-cache tests).
vi.mock("@/lib/ttl-cache", async (load) => ({ ...(await load<object>()), memoPublic: <V,>(fn: (key: string) => Promise<V>) => fn }));
vi.mock("@sentry/nextjs/config", () => ({ withSentryConfig: (value: unknown) => value }));

import config from "../next.config";
import { GET as calendarGET } from "@/app/calendar/[...parts]/route";
import { GET as embedGET } from "@/app/embed/[city]/route";
import { creditFor, parseCalendarPath, toIcsEvents, widgetCode, widgetHtml, widgetWhen, type FeedRow } from "@/lib/city-feed";
import { buildCalendar } from "@/lib/discovery/events-ics";
import { EMBED_POLICY } from "@/lib/csp";
import { edgeCacheControl } from "@/lib/edge-cache";
import { firstName } from "@/lib/outing-preview";
import { reuseAllowed, shareAlike } from "@/lib/reuse";
import { googleCalendarUrl, webcalUrl } from "@/components/city-feeds/city-feeds";

const row = (over: Partial<FeedRow> = {}): FeedRow => ({
  id: "ev1", slug: "jazz-night-ev1", title: "Jazz night", startsAt: new Date("2027-01-08T19:30:00Z"), endsAt: new Date("2027-01-08T22:00:00Z"),
  timezone: "Europe/Berlin", updatedAt: new Date("2027-01-01T10:00:00Z"), tags: [], sourceKey: "berlin-open", status: "PUBLISHED",
  calendarSequence: 2, venueName: "Kulturhaus", address: "Hauptstr. 1", attribution: "", venue: null, ...over,
});
const sources = new Map([["berlin-open", { key: "berlin-open", name: "Berlin open data", attribution: "Events: City of Berlin, CC BY 4.0", license: "CC BY 4.0" }]]);

describe("licence rule (lib/reuse.ts)", () => {
  it("reuses listings created here, member calendars and sources whose licence allows it, nothing else", () => {
    expect(reuseAllowed({ sourceKey: null })).toBe(true);
    expect(reuseAllowed({ sourceKey: "a", source: { commercialUse: "ALLOWED", ownerId: null } })).toBe(true);
    expect(reuseAllowed({ sourceKey: "ical:x", source: { commercialUse: "UNVERIFIED", ownerId: "u1" } })).toBe(true);
    expect(reuseAllowed({ sourceKey: "tm", source: { commercialUse: "UNVERIFIED", ownerId: null } })).toBe(false);
    expect(reuseAllowed({ sourceKey: "sports", source: { commercialUse: "RESTRICTED", ownerId: null } })).toBe(false);
    expect(reuseAllowed({ sourceKey: "gone", source: null })).toBe(false);
  });
  it("spots share-alike licences", () => {
    for (const l of ["ODbL 1.0", "Open Database License (ODbL)", "CC BY-SA 4.0", "CC-BY-SA", "Share-alike"]) expect(shareAlike(l)).toBe(true);
    for (const l of ["CC BY 4.0", "CC0", "MIT", "KOGL Type 1", "Licence Ouverte 2.0", "Modellicentie Gratis Hergebruik v1.0", ""]) expect(shareAlike(l)).toBe(false);
  });
});

describe("calendar paths", () => {
  it("accepts a city and an optional topic ending in .ics", () => {
    expect(parseCalendarPath(["berlin-de.ics"])).toEqual({ city: "berlin-de", topic: null });
    expect(parseCalendarPath(["Berlin-DE", "concerts.ics"])).toEqual({ city: "berlin-de", topic: "concerts" });
    for (const bad of [[], ["berlin"], ["a", "b", "c.ics"], ["../x.ics"], ["-x.ics"], [".ics"], ["x".repeat(90) + ".ics"]]) expect(parseCalendarPath(bad)).toBeNull();
  });
  it("builds webcal and Google Calendar subscribe links", () => {
    expect(webcalUrl("/calendar/berlin-de.ics")).toMatch(/^webcal:\/\/[^/]+\/calendar\/berlin-de\.ics$/);
    expect(googleCalendarUrl("/calendar/berlin-de.ics")).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/r\?cid=webcal%3A%2F%2F/);
  });
});

describe("calendar content", () => {
  it("names the calendar, asks apps to refresh twice a day and carries the credit line", () => {
    const text = buildCalendar(toIcsEvents([row()], "Berlin", sources), { name: "Events in Berlin", description: "Public events", refreshHours: 12 });
    expect(text).toContain("X-WR-CALNAME:Events in Berlin\r\n");
    expect(text).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT12H\r\n");
    expect(text).toContain("X-PUBLISHED-TTL:PT12H\r\n");
    expect(text).toContain("SUMMARY:Jazz night");
    expect(text).toContain("LOCATION:Kulturhaus\\, Hauptstr. 1\\, Berlin");
    expect(text).toContain("SEQUENCE:2");
    expect(text.replace(/\r\n /g, "")).toContain("Listing: Events: City of Berlin\\, CC BY 4.0");
    expect(text).toMatch(/URL:https?:\/\/[^\r]+\/events\/jazz-night-ev1/);
    expect(text).not.toContain("RRULE");
  });
  it("without meta the calendar is unchanged (single event download)", () => {
    const text = buildCalendar(toIcsEvents([row()], "Berlin", sources));
    expect(text).not.toContain("X-WR-CALNAME");
    expect(text).not.toContain("\r\n\r\n");
  });
  it("credit: the listing's own line first, then the source's, then its name and licence", () => {
    expect(creditFor(row({ attribution: "Photo and text: Kulturhaus" }), sources)).toBe("Photo and text: Kulturhaus");
    expect(creditFor(row(), sources)).toBe("Events: City of Berlin, CC BY 4.0");
    expect(creditFor(row({ sourceKey: "x" }), new Map([["x", { key: "x", name: "X data", attribution: "", license: "ODbL" }]]))).toBe("X data, ODbL");
    expect(creditFor(row({ sourceKey: null }), sources)).toBe("");
  });
});

describe("widget page", () => {
  it("is plain HTML: no script, escaped text, links back in a new tab, credit line", () => {
    const html = widgetHtml({ slug: "berlin-de", name: "Berlin", timezone: "Europe/Berlin" }, [row({ title: `<img src=x onerror="alert(1)">` })], sources);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(html).toMatch(/href="https?:\/\/[^"]+\/events\/jazz-night-ev1" target="_blank" rel="noopener"/);
    expect(html).toMatch(/href="https?:\/\/[^"]+\/cities\/berlin-de" target="_blank" rel="noopener">More in Berlin on Meet-Date-Party/);
    expect(html).toContain("Listings: Events: City of Berlin, CC BY 4.0");
    expect(html).toContain("Fri 8 Jan, 20:30 · Kulturhaus");
  });
  it("says so when there is nothing this week", () => {
    expect(widgetHtml({ slug: "x", name: "X", timezone: "UTC" }, [], sources)).toContain("No public events listed for the next 7 days yet.");
  });
  it("shows a date without a time for all-day listings, in the event's time zone", () => {
    expect(widgetWhen(row({ tags: ["all-day"], startsAt: new Date("2027-01-08T23:00:00Z"), endsAt: null }), "UTC")).toBe("Sat 9 Jan");
  });
  it("the copy code is an iframe of /embed/<city> with a title", () => {
    const code = widgetCode({ slug: "berlin-de", name: "Berlin & Co" });
    expect(code).toMatch(/^<iframe src="https?:\/\/[^"]+\/embed\/berlin-de" title="This week in Berlin &amp; Co"/);
  });
});

describe("routes", () => {
  beforeEach(() => {
    state.cities = [{ id: "c1", slug: "berlin-de", name: "Berlin", timezone: "Europe/Berlin" }];
    state.sources = [...sources.values()];
    state.events = [row()];
    state.eventQueries = [];
  });
  const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

  it("serves a cacheable calendar with an ETag and answers 304 to a matching If-None-Match", async () => {
    const res = await calendarGET(new Request("https://x/calendar/berlin-de.ics"), params({ parts: ["berlin-de.ics"] }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("cache-control")).toMatch(/^public, max-age=3600, s-maxage=21600/);
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    const body = await res.text();
    expect(body).toContain("X-WR-CALNAME:Events in Berlin · Meet-Date-Party");
    const etag = res.headers.get("etag")!;
    const again = await calendarGET(new Request("https://x/calendar/berlin-de.ics", { headers: { "if-none-match": etag } }), params({ parts: ["berlin-de.ics"] }));
    expect(again.status).toBe(304);
  });
  it("asks the database only for reusable, physical, public events in the window, at most 250", async () => {
    await calendarGET(new Request("https://x/calendar/berlin-de/concerts.ics"), params({ parts: ["berlin-de", "concerts.ics"] }));
    const q = state.eventQueries[0] as { take: number; where: { AND: Record<string, unknown>[] } };
    expect(q.take).toBe(250);
    const where = JSON.stringify(q.where);
    expect(where).toContain('"visibility":"PUBLIC"');
    expect(where).toContain('"isAdult":false');
    expect(where).toContain('"sourceKey":{"in":["berlin-open"]}');
    expect(where).toContain('"sourceKey":null');
    expect(where).toContain('"longRunning":false');
    expect(where).toContain('"concert"');
  });
  it("keeps share-alike sources out of the calendar file but not out of the widget", async () => {
    state.sources = [...sources.values(), { key: "paris-odbl", name: "Paris", attribution: "Paris, ODbL", license: "ODbL" }];
    state.cities.push({ id: "c2", slug: "paris-fr", name: "Paris", timezone: "Europe/Paris" });
    await calendarGET(new Request("https://x/calendar/paris-fr.ics"), params({ parts: ["paris-fr.ics"] }));
    expect(JSON.stringify(state.eventQueries.at(-1))).not.toContain("paris-odbl");
    await embedGET(new Request("https://x/embed/paris-fr"), params({ city: "paris-fr" }));
    expect(JSON.stringify(state.eventQueries.at(-1))).toContain("paris-odbl");
  });
  it("404 for an unknown city or topic", async () => {
    expect((await calendarGET(new Request("https://x/calendar/nowhere.ics"), params({ parts: ["nowhere.ics"] }))).status).toBe(404);
    expect((await calendarGET(new Request("https://x/calendar/berlin-de/knitting.ics"), params({ parts: ["berlin-de", "knitting.ics"] }))).status).toBe(404);
    expect((await calendarGET(new Request("https://x/calendar/berlin-de"), params({ parts: ["berlin-de"] }))).status).toBe(404);
  });
  it("serves the widget with its own frame policy and no referrer", async () => {
    const res = await embedGET(new Request("https://x/embed/berlin-de"), params({ city: "berlin-de" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBe(EMBED_POLICY);
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.text()).toContain("This week in Berlin");
    expect((await embedGET(new Request("https://x/embed/nowhere"), params({ city: "nowhere" }))).status).toBe(404);
  });
});

describe("headers for the widget", () => {
  it("lets any site frame /embed/<city> and nothing else", async () => {
    const rules = (await config.headers?.()) ?? [];
    const all = rules.find((r) => r.source === "/:path*")!;
    const embed = rules.find((r) => r.source === "/embed/:city")!;
    expect(rules.indexOf(embed)).toBeGreaterThan(rules.indexOf(all));
    expect(embed.headers).toContainEqual({ key: "Content-Security-Policy", value: EMBED_POLICY });
    expect(all.headers).toContainEqual({ key: "X-Frame-Options", value: "DENY" });
    expect(EMBED_POLICY).toContain("frame-ancestors *");
    expect(EMBED_POLICY).toContain("default-src 'none'");
    expect(EMBED_POLICY).not.toContain("script-src");
  });
  it("the proxy leaves the widget's cache and policy alone", () => {
    const input = { method: "GET", hasSessionCookie: false, isRouterRequest: false, isAdminHost: false };
    expect(edgeCacheControl({ ...input, pathname: "/embed/berlin-de" })).toBeNull();
    expect(edgeCacheControl({ ...input, pathname: "/calendar/berlin-de.ics" })).toBeNull();
    expect(edgeCacheControl({ ...input, pathname: "/embedded" })).not.toBeNull();
  });
});

describe("host first name on shared outing links", () => {
  it("keeps only a plain first name", () => {
    expect(firstName("Anna Schmidt")).toBe("Anna");
    expect(firstName("  Émile  Zola ")).toBe("Émile");
    expect(firstName("José.")).toBe("José");
    for (const bad of ["", null, "anna@example.com", "https://x.y", "user12345", "@anna", "1234", "x".repeat(25)]) expect(firstName(bad)).toBeNull();
  });
});
