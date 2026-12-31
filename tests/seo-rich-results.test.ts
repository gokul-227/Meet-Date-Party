// Offline version of the checks Google's Rich Results Test runs on Event pages (developers.google.com/search/docs/
// appearance/structured-data/event), plus the metadata builders' length limits. Fixtures cover a full listing, a
// bare imported listing (no venue row, no price, no photo) and a cancelled multi-day event.
import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  eventJsonLd,
  eventMetaDescription,
  eventTitle,
  isoWithOffset,
  jsonLd,
  listingJsonLd,
  organizationJsonLd,
  profileJsonLd,
  venueJsonLd,
} from "@/lib/seo";
import { eventSegmentFile, parseEventSegment, parseSitemapFile } from "@/lib/sitemap";
import { HUB_MIN_ITEMS, TOPICS, thingsToDoHref, topicForCategory } from "@/lib/things-to-do";

type Node = Record<string, unknown>;
const ISO_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/;
const SCHEMA = "https://schema.org/";

/** Errors (missing required fields / invalid values) and warnings (missing recommended fields) for one Event. */
export function checkEvent(e: Node) {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (e["@type"] !== "Event") errors.push("@type");
  if (typeof e.name !== "string" || !e.name) errors.push("name");
  if (typeof e.startDate !== "string" || !ISO_OFFSET.test(e.startDate)) errors.push("startDate");
  if (e.endDate !== undefined && (typeof e.endDate !== "string" || !ISO_OFFSET.test(e.endDate))) errors.push("endDate");
  if (e.endDate && e.startDate && new Date(e.endDate as string) < new Date(e.startDate as string)) errors.push("endDate<startDate");
  const loc = e.location as Node | undefined;
  if (!loc || loc["@type"] !== "Place") errors.push("location");
  else {
    if (!loc.name) warnings.push("location.name");
    const a = loc.address as Node | undefined;
    if (!a || a["@type"] !== "PostalAddress" || !a.addressLocality || !a.addressCountry) errors.push("location.address");
    else if (!a.streetAddress) warnings.push("location.address.streetAddress");
  }
  for (const k of ["endDate", "description", "image", "offers", "organizer", "performer", "eventStatus", "eventAttendanceMode"])
    if (e[k] === undefined) warnings.push(k);
  if (e.image !== undefined) {
    const imgs = Array.isArray(e.image) ? e.image : [e.image];
    if (!imgs.length || imgs.some((u) => typeof u !== "string" || !/^https?:\/\//.test(u))) errors.push("image");
  }
  if (e.eventStatus !== undefined && !String(e.eventStatus).startsWith(SCHEMA + "Event")) errors.push("eventStatus");
  if (e.eventAttendanceMode !== undefined && !String(e.eventAttendanceMode).startsWith(SCHEMA)) errors.push("eventAttendanceMode");
  const o = e.offers as Node | undefined;
  if (o) {
    if (o["@type"] !== "Offer" && o["@type"] !== "AggregateOffer") errors.push("offers.@type");
    if (!o.url) warnings.push("offers.url");
    if (o.availability !== undefined && !String(o.availability ?? "").startsWith(SCHEMA)) warnings.push("offers.availability");
    const price = o["@type"] === "AggregateOffer" ? o.lowPrice : o.price;
    if (price === undefined) warnings.push("offers.price");
    else {
      if (!/^\d+(\.\d+)?$/.test(String(price))) errors.push("offers.price");
      if (!/^[A-Z]{3}$/.test(String(o.priceCurrency))) errors.push("offers.priceCurrency");
    }
    if (o.validFrom !== undefined && Number.isNaN(Date.parse(String(o.validFrom)))) errors.push("offers.validFrom");
  }
  const org = e.organizer as Node | undefined;
  if (org && (!org.name || !org.url)) warnings.push("organizer.name/url");
  return { errors, warnings };
}

/** Every Event node in a JSON-LD document, as Google would extract it (nested ones included). */
function events(doc: unknown): Node[] {
  const out: Node[] = [];
  const walk = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (n && typeof n === "object") {
      if ((n as Node)["@type"] === "Event") out.push(n as Node);
      Object.values(n).forEach(walk);
    }
  };
  walk(doc);
  return out;
}
const parse = (data: unknown) => JSON.parse(jsonLd(data)) as { "@context": string; "@graph": Node[] };

const city = { slug: "berlin-de", name: "Berlin", countryCode: "DE", country: { name: "Germany" } };
const baseEvent = {
  slug: "techno-night-abc123",
  sourceKey: "ra",
  attribution: "Data: Example feed (CC BY 4.0)",
  title: "Techno Night",
  description: "Four DJs, two floors.",
  category: "techno",
  startsAt: new Date("2026-12-12T22:00:00Z"),
  endsAt: new Date("2026-12-13T05:00:00Z"),
  timezone: "Europe/Berlin",
  venueName: "Tresor",
  address: "Köpenicker Str. 70, 10179 Berlin",
  lat: 52.51,
  lng: 13.42,
  priceMinCents: 1500,
  priceMaxCents: 2500,
  currency: "EUR",
  isFree: false,
  ticketUrl: "https://tickets.example.com/techno",
  externalUrl: "https://example.com/e/1",
  imageUrl: "https://img.example.com/1.jpg",
  isAdult: false,
  visibility: "PUBLIC",
  status: "PUBLISHED",
  updatedAt: new Date("2026-12-01T10:00:00Z"),
  city,
  venue: { slug: "tresor-x1", name: "Tresor", address: "Köpenicker Str. 70", lat: 52.51, lng: 13.42, adultOnly: false },
  organizer: { slug: "tresor-records", name: "Tresor Records", website: "https://tresor.example" },
  artists: [{ artist: { name: "DJ One", slug: "dj-one" } }],
  source: { name: "Example feed", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/", attribution: "" },
};
const bareEvent = {
  ...baseEvent,
  slug: "sprachcafe-0w60z0",
  title: "Sprachcafé für Frauen",
  description: "",
  category: "community",
  venue: null,
  venueName: "Stadtteilbibliothek Buch",
  address: "Wiltbergstraße 19, 13125 Berlin",
  lat: null,
  lng: null,
  priceMinCents: null,
  priceMaxCents: null,
  isFree: true,
  ticketUrl: "",
  externalUrl: "",
  imageUrl: "",
  organizer: null,
  artists: [],
  source: null,
  endsAt: null,
};
const cancelled = { ...baseEvent, slug: "expo-1", title: "Winter Expo", status: "CANCELED", endsAt: new Date("2027-01-20T18:00:00Z") };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const asEvent = (x: unknown) => x as any;

describe("Event rich result (offline Rich Results Test)", () => {
  it.each([
    ["full listing", baseEvent],
    ["bare imported listing", bareEvent],
    ["cancelled multi-day", cancelled],
  ])("%s has no errors", (_, fixture) => {
    const doc = parse(eventJsonLd(asEvent(fixture), "Facts-only description."));
    expect(doc["@context"]).toBe("https://schema.org");
    const evs = events(doc);
    expect(evs).toHaveLength(1); // one Event per page (no duplicates from @id references or microdata)
    expect(checkEvent(evs[0]).errors).toEqual([]);
  });
  it("full listing keeps only city-level location", () => {
    const ev = events(parse(eventJsonLd(asEvent(baseEvent))))[0];
    expect(checkEvent(ev).warnings).toEqual(["location.address.streetAddress"]);
    expect(ev.location).not.toHaveProperty("geo");
    expect(ev.location).not.toHaveProperty("address.streetAddress");
    expect(ev.startDate).toBe("2026-12-12T23:00:00+01:00");
    expect(ev.endDate).toBe("2026-12-13T06:00:00+01:00");
    expect((ev.offers as Node)["@type"]).toBe("AggregateOffer");
    expect((ev.offers as Node).url).toBe("https://tickets.example.com/techno");
    expect(ev.performer).toEqual([expect.objectContaining({ name: "DJ One" })]);
  });
  it("always has an image at least 1200px wide (the OG card) after the listing photo", () => {
    const full = events(parse(eventJsonLd(asEvent(baseEvent))))[0].image as string[];
    expect(full[0]).toBe("https://img.example.com/1.jpg");
    expect(full[1]).toMatch(/\/og\/event\/techno-night-abc123$/);
    expect(events(parse(eventJsonLd(asEvent(bareEvent))))[0].image).toEqual([expect.stringMatching(/\/og\/event\//)]);
  });
  it("does not invent organizer, performer, geo or price", () => {
    const ev = events(parse(eventJsonLd(asEvent({ ...bareEvent, isFree: false }))))[0];
    expect(ev.organizer).toBeUndefined();
    expect(ev.performer).toBeUndefined();
    expect((ev.location as Node).geo).toBeUndefined();
    expect(ev.offers).toBeUndefined();
  });
  it("only emits supported prices and does not infer a sale date", () => {
    const free = events(parse(eventJsonLd(asEvent({ ...bareEvent, isFree: true, currency: "EUR" }))))[0];
    expect(free.offers).toMatchObject({ price: "0", priceCurrency: "EUR" });
    expect(free.offers).not.toHaveProperty("validFrom");
    expect(events(parse(eventJsonLd(asEvent({ ...baseEvent, currency: "" }))))[0].offers).toBeUndefined();
  });
  it("marks cancelled events and keeps the attribution on the WebPage node", () => {
    const doc = parse(eventJsonLd(asEvent(cancelled)));
    expect(events(doc)[0].eventStatus).toBe("https://schema.org/EventCancelled");
    const page = doc["@graph"].find((n) => n["@type"] === "WebPage")!;
    expect(page.creditText).toBe("Data: Example feed (CC BY 4.0)");
    expect(page.license).toBe("https://creativecommons.org/licenses/by/4.0/");
    const crumbs = doc["@graph"].find((n) => n["@type"] === "BreadcrumbList")!;
    expect((crumbs.itemListElement as Node[]).length).toBe(4);
  });
});

describe("event metadata", () => {
  it("title follows '<Event> – <Venue>, <City> · <Day Date>' within 60 characters", () => {
    expect(eventTitle(asEvent(baseEvent))).toBe("Techno Night – Tresor, Berlin · Sat 12 Dec");
    const long = eventTitle(asEvent({ ...baseEvent, title: "Das Digital-Zebra: die öffentliche Digital-Beratung in der Bibliothek" }));
    expect(long.length).toBeLessThan(60);
  });
  it("drops the venue, then the city, before clipping the name", () => {
    const t = eventTitle(asEvent({ ...baseEvent, title: "Weihnachtsmarkt am Gendarmenmarkt mit Musik" }));
    expect(t.length).toBeLessThan(60);
    expect(t).toContain("Sat 12 Dec");
  });
  it("description leads with date, venue and city and stays within 155 characters", () => {
    const d = eventMetaDescription(asEvent(baseEvent), "Four DJs, two floors. ".repeat(20));
    expect(d.startsWith("Sat 12 Dec at Tresor, Berlin. Four DJs")).toBe(true);
    expect(d.length).toBeLessThan(155);
    // Two dates of a recurring listing with the same source text get different descriptions.
    const d2 = eventMetaDescription(asEvent({ ...baseEvent, startsAt: new Date("2026-12-19T22:00:00Z") }), "Four DJs, two floors.");
    expect(d2).not.toBe(eventMetaDescription(asEvent(baseEvent), "Four DJs, two floors."));
  });
  it("isoWithOffset handles DST and unknown zones", () => {
    expect(isoWithOffset(new Date("2026-07-01T12:00:00Z"), "Europe/Berlin")).toBe("2026-07-01T14:00:00+02:00");
    expect(isoWithOffset(new Date("2026-12-01T12:00:00Z"), "America/New_York")).toBe("2026-12-01T07:00:00-05:00");
    expect(isoWithOffset(new Date("2026-12-01T12:00:00Z"), "Not/AZone")).toBe("2026-12-01T12:00:00Z");
  });
});

describe("other JSON-LD builders", () => {
  it("venue: LocalBusiness subtype with address and geo, no nested Event stubs", () => {
    const v = {
      slug: "tresor-x1", sourceKey: null, attribution: "", name: "Tresor", category: "NIGHTCLUB", description: "", address: "Köpenicker Str. 70",
      lat: 52.5, lng: 13.4, website: "https://tresor.example", phone: "", openingHours: "", priceLevel: 2, adultOnly: false, imageUrl: "",
      status: "ACTIVE", ratingAvg: 0, ratingCount: 0, updatedAt: new Date(), neighborhood: null, _count: { events: 1 }, city,
      events: [{ slug: "techno-night-abc123", title: "Techno Night", startsAt: new Date(), timezone: "Europe/Berlin" }], source: null,
    };
    const doc = parse(venueJsonLd(asEvent(v)));
    const biz = doc["@graph"][0];
    expect(biz["@type"]).toBe("NightClub");
    expect((biz.address as Node).addressLocality).toBe("Berlin");
    expect(biz.geo).toBeDefined();
    expect(events(doc)).toHaveLength(0);
  });
  it("home: WebSite with SearchAction and Organization", () => {
    const [site, org] = organizationJsonLd();
    expect(site["@type"]).toBe("WebSite");
    expect((site.potentialAction as Node)["query-input"]).toBe("required name=search_term_string");
    expect(org["@type"]).toBe("Organization");
  });
  it("organizer and listing pages: ItemList of event/guide URLs + breadcrumbs", () => {
    const o = {
      slug: "tresor-records", name: "Tresor Records", bio: "", website: "https://tresor.example", updatedAt: new Date(), city: null,
      events: [{ slug: "techno-night-abc123", title: "Techno Night", startsAt: new Date(), timezone: "Europe/Berlin", venueName: "Tresor", city }],
    };
    const doc = parse(profileJsonLd("organizers", asEvent(o)));
    expect(doc["@graph"][0]["@type"]).toBe("Organization");
    expect(((doc["@graph"][1].hasPart as Node).itemListElement as Node[])[0].url).toMatch(/\/events\/techno-night-abc123$/);
    const list = parse(listingJsonLd("/events", "Events", [{ name: "Things to do in Berlin", path: "/things-to-do/berlin-de" }]));
    expect((list["@graph"][0].mainEntity as Node)["@type"]).toBe("ItemList");
    expect(breadcrumbJsonLd([["Events", "/events"]]).itemListElement).toHaveLength(2);
  });
});

describe("segmented sitemaps and hubs", () => {
  it("round-trips city/month event files and keeps legacy names", () => {
    const f = eventSegmentFile("berlin-de", "2026-12", 0);
    expect(f).toBe("events_berlin-de_2026-12_0");
    expect(parseEventSegment(f + ".xml")).toEqual({ city: "berlin-de", month: "2026-12", chunk: 0 });
    expect(parseEventSegment("events_../x_2026-12_0")).toBeNull();
    expect(parseSitemapFile("organizers-0.xml")).toEqual({ section: "organizers", chunk: 0 });
    expect(parseSitemapFile("events-1")).toEqual({ section: "events", chunk: 1 });
  });
  it("hub URLs and thresholds", () => {
    expect(thingsToDoHref("paris-fr", "free", "tonight")).toBe("/things-to-do/paris-fr/free/tonight");
    expect(thingsToDoHref("paris-fr", null, "tonight")).toBe("/things-to-do/paris-fr");
    expect(HUB_MIN_ITEMS).toBe(5);
    expect(TOPICS.find((t) => t.slug === "free")?.free).toBe(true);
    // The free topic is never an event's category topic.
    expect(topicForCategory("community")?.slug).toBe("community");
  });
});
