import { effectiveEnd, isAllDay, calendarDates } from "@/lib/all-day";
import { LINKEDIN_URL } from "@/lib/legal";
import { setting } from "@/lib/platform-settings";
import { plainEventText } from "@/lib/plain-event-text";
// Server-only SEO helpers: canonical URLs, per-route metadata, JSON-LD and loaders for the server-rendered
// summaries that crawlers see before the client discovery UI hydrates. No personal data is emitted: only
// public listing fields (events, venues, cities, communities) and the generic contact address.
import { cache } from "react";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { creatorCards } from "@/lib/queries";
import { memoPublic } from "@/lib/ttl-cache";
import { resolveCitySlug } from "@/lib/discovery/handlers/geo";
import { eventAutoDescription, tidyName, venueAutoDescription } from "@/lib/seo-descriptions";
import { landingCounts } from "@/lib/things-to-do-server";
import { INDEX_MIN_ITEMS, topicForCategory } from "@/lib/things-to-do";

export const SITE_NAME = "Meet-Date-Party";
export const SITE_DESCRIPTION =
  "Discover events, nightlife, venues, communities, creators and people to go out with — anywhere in the world.";
export const CONTACT_EMAIL = "contact@meet-date-party.com";

// Production builds prerender static pages (legal, about) without APP_URL, so the fallback there is the live
// origin: a localhost canonical once leaked into /privacy and /terms.
export const PRODUCTION_URL = "https://meet-date-party.com";
export const siteUrl = () =>
  (process.env.APP_URL || (process.env.NODE_ENV === "production" ? PRODUCTION_URL : "http://localhost:3000")).replace(/\/+$/, "");
export const absUrl = (path: string) =>
  siteUrl() + (path.startsWith("/") ? path : "/" + path);

export const clip = (s: string, n = 160) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
};
const httpsImage = (u: string | null | undefined) =>
  u && /^https?:\/\//i.test(u) ? u : undefined;

// No canonical: the root layout's would name the home page as the original of every private page.
export const NOINDEX: Metadata = { robots: { index: false, follow: false }, alternates: { canonical: null } };
/** Thin pages: kept out of the index, but links on them are still followed. */
export const NOINDEX_FOLLOW: Metadata = { robots: { index: false, follow: true } };

/**
 * Search-result titles are cut at about 60 characters. Returns the first candidate that fits with the
 * " | Meet-Date-Party" suffix, else the first that fits alone, else the first one clipped. Absolute, so the root
 * layout template does not append the suffix a second time.
 */
export function fitTitle(...candidates: string[]): { absolute: string } {
  const suffix = ` | ${SITE_NAME}`;
  const xs = candidates.map((c) => c.replace(/\s+/g, " ").trim()).filter(Boolean);
  const withSuffix = xs.find((c) => c.length + suffix.length < 60);
  if (withSuffix) return { absolute: withSuffix + suffix };
  const alone = xs.find((c) => c.length < 60);
  return { absolute: alone ?? clip(xs[0] ?? SITE_NAME, 59) };
}

// ── loaders (React cache: generateMetadata and the page share one query per request; memoPublic: public rows are
// shared across requests for 2 min, so anonymous page views skip Neon entirely) ──
// Licence and credit line of the data source a listing was imported from (DataSource.key = sourceKey).
const loadSource = cache(async (key: string | null) =>
  key
    ? db.dataSource.findUnique({
        where: { key },
        select: {
          name: true,
          license: true,
          licenseUrl: true,
          attribution: true,
          // Whether the listing may be copied into search results (lib/reuse.ts).
          commercialUse: true,
          ownerId: true,
        },
      })
    : null,
);
const withSource = async <T extends { sourceKey: string | null }>(
  row: T | null,
) =>
  row
    ? { ...row, source: await loadSource(row.sourceKey).catch(() => null) }
    : null;

export const loadEvent = cache(memoPublic(async (slug: string) =>
  withSource(
    await db.event.findUnique({
      where: { slug },
      select: {
        slug: true,
        sourceKey: true, tags: true,
        attribution: true,
        title: true,
        description: true,
        category: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        venueName: true,
        address: true,
        lat: true,
        lng: true,
        priceMinCents: true,
        priceMaxCents: true,
        currency: true,
        isFree: true,
        ticketUrl: true,
        externalUrl: true,
        imageUrl: true,
        isAdult: true,
        visibility: true,
        status: true,
        updatedAt: true,
        city: {
          select: {
            slug: true,
            name: true,
            countryCode: true,
            country: { select: { name: true } },
          },
        },
        venue: {
          select: {
            slug: true,
            name: true,
            address: true,
            lat: true,
            lng: true,
            adultOnly: true,
          },
        },
        organizer: { select: { slug: true, name: true, website: true } },
        artists: {
          select: { artist: { select: { name: true, slug: true } } },
          take: 10,
        },
      },
    }),
  ),
  120_000,
));
type SeoEvent = NonNullable<Awaited<ReturnType<typeof loadEvent>>>;
export const isIndexableEvent = (e: SeoEvent) =>
  e.visibility === "PUBLIC" &&
  !e.isAdult &&
  !e.venue?.adultOnly &&
  (e.status === "PUBLISHED" || e.status === "CANCELED");
/** An event with no venue and no address has nothing to show on a map or in a rich result: noindex. */
export const isThinEvent = (e: { venueName: string; address: string; venue: unknown }) =>
  !e.venue && !e.venueName.trim() && !e.address.trim();
/** Keep public cancellation notices readable without advertising them as upcoming events. */
export function eligibleEvent(e: SeoEvent, now = new Date()) {
  return isIndexableEvent(e) && e.status === "PUBLISHED" && !isThinEvent(e) &&
    effectiveEnd(e) > now && !!e.title.trim() && !!plainEventText(e.description).trim();
}

/** A venue with no name, or with neither an address nor upcoming events, is a near-empty page: noindex. */
export const isThinVenue = (v: { name: string; address: string; _count: { events: number } }) =>
  !tidyName(v.name) || (!v.address.trim() && v._count.events === 0);

/** Facts-only description used when the listing has none (see seo-descriptions.ts). */
export async function eventDescription(e: SeoEvent) {
  if (e.description.trim()) return plainEventText(e.description);
  const topic = topicForCategory(e.category);
  const n = topic ? ((await landingCounts().catch(() => null))?.get(e.city.slug)?.topics[topic.slug] ?? 0) : 0;
  return eventAutoDescription({
    title: e.title,
    category: e.category,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    timezone: e.timezone,
    venueName: e.venue?.name || e.venueName,
    address: "",
    city: e.city.name,
    country: e.city.country.name,
    isFree: e.isFree,
    priceMinCents: e.priceMinCents,
    priceMaxCents: e.priceMaxCents,
    currency: e.currency,
    organizer: e.organizer?.name,
    artists: e.artists.map((a) => a.artist.name),
    status: e.status,
    similar: topic && n > 1 ? { count: n - 1, noun: topic.noun } : null,
  });
}
export function venueDescription(v: SeoVenue) {
  if (v.description.trim()) return v.description;
  return venueAutoDescription({
    name: v.name,
    category: v.category,
    address: v.address,
    neighbourhood: v.neighborhood?.name,
    city: v.city.name,
    country: v.city.country.name,
    openingHours: v.openingHours,
    priceLevel: v.priceLevel,
    ratingAvg: v.ratingAvg,
    ratingCount: v.ratingCount,
    upcomingEvents: v._count.events,
    nextEvent: v.events[0] ?? null,
  });
}

/** Where a deleted (finished) event's URL should now point: its city page, or null when we never knew it. */
export async function removedEventTarget(slug: string): Promise<string | null> {
  const t = await db.eventTombstone.findUnique({ where: { slug }, select: { citySlug: true } }).catch(() => null);
  return t ? `/cities/${t.citySlug}` : null;
}

// Counts are separate queries on purpose: a filtered relation `_count` makes Prisma group EVERY event by venue (or city)
// for a single page, and search robots open tens of thousands of these pages.
const venueEventFilter = (now: Date) => ({ visibility: "PUBLIC" as const, status: "PUBLISHED" as const, isAdult: false, schedule: { effectiveEnd: { gt: now } } });
export const loadVenue = cache(memoPublic(async (slug: string) => {
  const now = new Date();
  const [row, events] = await Promise.all([
    db.venue.findUnique({
      where: { slug },
      select: {
        slug: true,
        sourceKey: true,
        attribution: true,
        name: true,
        category: true,
        description: true,
        address: true,
        lat: true,
        lng: true,
        website: true,
        phone: true,
        openingHours: true,
        priceLevel: true,
        adultOnly: true,
        imageUrl: true,
        status: true,
        ratingAvg: true,
        ratingCount: true,
        updatedAt: true,
        neighborhood: { select: { name: true } },
        city: {
          select: {
            slug: true,
            name: true,
            countryCode: true,
            country: { select: { name: true } },
          },
        },
        events: {
          where: venueEventFilter(now),
          orderBy: { startsAt: "asc" },
          take: 10,
          select: { slug: true, title: true, startsAt: true, timezone: true },
        },
      },
    }),
    db.event.count({ where: { venue: { slug }, ...venueEventFilter(now) } }),
  ]);
  return withSource(row && { ...row, _count: { events } });
}, 120_000));

export const isThinHub = (count: number, least = INDEX_MIN_ITEMS) => count < least;
/** Upcoming events a city page needs to be indexed (Configuration in the staff console). */
export const cityMinEvents = () => setting("seo.indexMinEvents", INDEX_MIN_ITEMS);

export const cityEventFilter = (now: Date) => ({
  visibility: "PUBLIC" as const,
  status: "PUBLISHED" as const,
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  schedule: { effectiveEnd: { gt: now } },
});

export const loadCity = cache(memoPublic(async (input: string) => {
  const slug = await resolveCitySlug(input);
  if (!slug) return null;
  const now = new Date();
  const row = await db.city.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      countryCode: true,
      lat: true,
      lng: true,
      timezone: true,
      country: { select: { name: true } },
      events: {
        where: cityEventFilter(now),
        orderBy: { startsAt: "asc" },
        take: 20,
        select: {
          slug: true,
          title: true,
          startsAt: true,
          timezone: true,
          venueName: true,
        },
      },
      venues: {
        where: { status: "ACTIVE", adultOnly: false },
        orderBy: [{ ratingCount: "desc" }, { name: "asc" }],
        take: 20,
        select: { slug: true, name: true, category: true },
      },
    },
  });
  if (!row) return null;
  const { id, ...city } = row;
  const [events, venues] = await Promise.all([
    db.event.count({ where: { cityId: id, ...cityEventFilter(now) } }),
    db.venue.count({ where: { cityId: id, status: "ACTIVE", adultOnly: false } }),
  ]);
  return { ...city, _count: { events, venues } };
}, 120_000));

export const loadCommunity = cache(memoPublic(async (slug: string) =>
  db.community.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      description: true,
      category: true,
      visibility: true,
      removed: true,
      memberCount: true,
      city: { select: { slug: true, name: true } },
    },
  }),
  120_000,
));

const upcomingEventsWhere = () => ({
  visibility: "PUBLIC" as const,
  status: "PUBLISHED" as const,
  isAdult: false,
  NOT: { venue: { adultOnly: true } },
  schedule: { effectiveEnd: { gt: new Date() } },
});
const eventTeaser = {
  orderBy: { startsAt: "asc" as const },
  take: 20,
  select: {
    slug: true,
    title: true,
    startsAt: true,
    timezone: true,
    venueName: true,
    city: { select: { slug: true, name: true } },
  },
};

export const loadOrganizer = cache(memoPublic(async (slug: string) =>
  db.organizer.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      bio: true,
      website: true,
      updatedAt: true,
      city: { select: { slug: true, name: true } },
      events: { where: upcomingEventsWhere(), ...eventTeaser },
    },
  }),
  120_000,
));

export const loadArtist = cache(memoPublic(async (slug: string) => {
  const a = await db.artist.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      bio: true,
      genres: true,
      updatedAt: true,
      events: {
        where: { event: upcomingEventsWhere() },
        orderBy: { event: { startsAt: "asc" } },
        take: 20,
        select: { event: { select: eventTeaser.select } },
      },
    },
  });
  return a ? { ...a, events: a.events.map((x) => x.event) } : null;
}, 120_000));

// ── formatting ──
/**
 * ISO 8601 with the local UTC offset of the event's time zone ("2026-12-12T20:00:00+01:00"), as Google's Event
 * rich results recommend. Falls back to UTC ("Z") for an unknown zone.
 */
export function isoWithOffset(d: Date, timeZone: string) {
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(d)
        .map((x) => [x.type, x.value]),
    );
    const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    const off = Math.round((local - Math.floor(d.getTime() / 1000) * 1000) / 60_000);
    const sign = off < 0 ? "-" : "+";
    const hh = String(Math.floor(Math.abs(off) / 60)).padStart(2, "0");
    const mm = String(Math.abs(off) % 60).padStart(2, "0");
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${sign}${hh}:${mm}`;
  } catch {
    return d.toISOString().replace(/\.\d{3}Z$/, "Z");
  }
}
export function shortDate(d: Date, timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone,
    })
      .format(d)
      .replace(",", "");
  } catch {
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })
      .format(d)
      .replace(",", "");
  }
}
/** "January 2027" in the city's own time zone, for titles of pages that list the month's events. */
export function monthYear(d: Date, timeZone: string) {
  const o: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" };
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  }
}
export function longDateTime(d: Date, timeZone: string) {
  const o: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(
      d,
    );
  }
}
const humanize = (s: string) =>
  s
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
const money = (cents: number) => (cents / 100).toFixed(2);

export function pageMeta(
  titleIn: string | { absolute: string },
  description: string,
  path: string,
  _image?: string,
  type: "website" | "article" = "website",
  _og?: string,
): Metadata {
  // Social cards carry the bare title; the site name is already og:site_name.
  const title = typeof titleIn === "string" ? titleIn : titleIn.absolute.replace(` | ${SITE_NAME}`, "");
  // Share the build-time artwork, never member photos or personalized previews.
  const image = "/og/brand";
  const images = [{ url: image, width: 1200, height: 630, alt: SITE_NAME }];
  return {
    title: typeof titleIn === "string" ? fitTitle(titleIn) : titleIn,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type,
      siteName: SITE_NAME,
      images,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export const LISTINGS: Record<string, [string, string]> = {
  everything: ["Explore everything", "Every part of Meet-Date-Party in one place: events, nightlife, places, communities, outings, dating, messages, tickets and help."],
  people: ["Meet people to go out with", "Find people for tonight, join a local community, meet professionals or date. Free, in any city, and you choose who can contact you."],
  videos: ["Event videos", "Watch short videos from concerts, club nights, festivals and meetups, then find the next event and the people to go with in your city."],
  discover: [
    "Discover events, places and people nearby",
    "Find what is on tonight and this weekend: events, nightlife, venues and communities in your city, with free ways to plan an outing with others.",
  ],
  events: [
    "Events near you",
    "Browse upcoming concerts, parties, meetups and festivals in cities around the world. See dates, venues and tickets, and find people to go with.",
  ],
  nightlife: [
    "Nightlife guide: clubs, parties and DJs",
    "Club nights, parties, live music and DJs in your city, tonight and this weekend. See line-ups, clubs, bars and opening hours, and find people to go with.",
  ],
  venues: [
    "Venues, bars, clubs and places to go",
    "Find bars, clubs, cafes, restaurants, galleries and music venues on a map, with addresses, opening hours and the events coming up at each place.",
  ],
  communities: [
    "Communities and groups",
    "Join free public communities for music, startups, sports, food, travel and more. Meet people with the same interests and plan outings together.",
  ],
  cities: [
    "Cities: events, nightlife and venues",
    "Explore events, nightlife and venues in cities around the world. Pick a city to see what is on this week and find people to go out with.",
  ],
  organizers: [
    "Event organizers",
    "Event organizers and promoters on Meet-Date-Party, with their upcoming events, venues and dates in cities around the world, with links to tickets.",
  ],
  artists: [
    "Artists and DJs",
    "Artists and DJs on Meet-Date-Party and where to see them play next: upcoming shows, club nights and festivals, with dates, venues and tickets.",
  ],
};

/**
 * Event page title: "<Event> – <Venue>, <City> · <Day Date>" within 60 characters. Parts are dropped from the right
 * (venue first, then city) until it fits; the site-name suffix is only added when there is room.
 */
export function eventTitle(e: Pick<SeoEvent, "title" | "venueName" | "startsAt" | "timezone"> & {
  venue: { name: string } | null;
  city: { name: string };
}) {
  const name = e.title.replace(/\s+/g, " ").trim();
  const place = tidyName(e.venue?.name || e.venueName || "");
  const date = shortDate(e.startsAt, e.timezone);
  const city = name.toLowerCase().includes(e.city.name.toLowerCase()) ? "" : e.city.name;
  const venue = place && !name.toLowerCase().includes(place.toLowerCase()) && place !== e.city.name ? place : "";
  const where = (v: string, c: string) => [v, c].filter(Boolean).join(", ");
  // Long names: keep the date (people search "<event> <date>") and clip the name instead.
  const clipped = `${clip(name, 59 - date.length - 3)} · ${date}`;
  const candidates = [where(venue, city), city, ""].map(w => `${name}${w ? ` – ${w}` : ""} · ${date}`);
  return fitTitle(candidates.find(t => t.length < 60) ?? clipped).absolute;
}

/**
 * Meta description for an event: leads with the facts people search for (date, venue, city) and then the listing's
 * own text, so "<event> <city>" queries match the snippet. Within 155 characters.
 */
export function eventMetaDescription(
  e: Pick<SeoEvent, "title" | "venueName" | "startsAt" | "timezone" | "isFree" | "status"> & {
    venue: { name: string } | null;
    city: { name: string };
  },
  body: string,
) {
  const place = tidyName(e.venue?.name || e.venueName || "");
  const lead = `${e.status === "CANCELED" ? "Cancelled: " : ""}${shortDate(e.startsAt, e.timezone)}${place ? ` at ${place}` : ""}, ${e.city.name}${e.isFree ? " · free entry" : ""}. `;
  // The auto description already starts with these facts; do not repeat them.
  const text = body.replace(/\s+/g, " ").trim();
  return clip(text.includes(e.city.name) && text.includes(e.title) ? text : lead + text, 154);
}

// Returned when a detail URL names an entity that does not exist (e.g. a past event the cleanup job deleted).
export const MISSING = Symbol("missing");
// Second segments that are app pages, not entity slugs (/events/tickets, /venues/favorites ...).
const NON_ENTITY = new Set(["new", "import", "tickets", "calendar", "favorites"]);

/** /<username>: a creator's own title and description, limited to what the public creator directory shows. */
export const loadCreatorCard = cache(async (username: string) => (await creatorCards(null, "", "", false, username))[0] ?? null);
export async function creatorMetadata(username: string): Promise<Metadata | null> {
  const c = await loadCreatorCard(username);
  if (!c) return null;
  return pageMeta(
    fitTitle(`${c.name} (@${c.username})`, c.name),
    clip(`${c.name}${c.category ? `, ${c.category.toLowerCase()} creator` : ""} on ${SITE_NAME}. ${c.bio}`, 154),
    `/${c.username}`,
    undefined,
    "website",
    `/og/creator/${c.username}`,
  );
}

/** Creator page JSON-LD: ProfilePage about the person, with the same public facts as the creator directory. */
export async function creatorJsonLd(username: string) {
  const c = await loadCreatorCard(username);
  if (!c) return null;
  const path = `/${c.username}`;
  const url = absUrl(path);
  return graph(
    {
      "@type": "ProfilePage",
      "@id": url + "#webpage",
      url,
      name: c.name,
      inLanguage: "en",
      isPartOf: { "@id": siteUrl() + "/#website" },
      breadcrumb: { "@id": url + "#breadcrumb" },
      mainEntity: {
        "@type": "Person",
        "@id": url + "#person",
        name: c.name,
        alternateName: c.username,
        identifier: c.username,
        url,
        ...(c.bio ? { description: clip(c.bio, 500) } : {}),
      },
    },
    { ...breadcrumbJsonLd([["Creators", "/creators"], [c.name, path]]), "@id": url + "#breadcrumb" },
  );
}

/** Metadata for a public discovery route, or null when the route is not one of ours. */
export async function discoveryMetadata(
  segments: string[],
): Promise<Metadata | typeof MISSING | null> {
  const [head, slug, extra] = segments;
  const path = "/" + segments.join("/");
  if (path === "/nightlife/clubs")
    return pageMeta("Nightclubs and dance venues", "Nightclubs, bars and music venues on a map, with addresses, opening hours and upcoming club nights. Pick a city and plan your next night out.", path, undefined, "website", "/og/page/nightlife");
  // Search results are not pages to index; the links on them are still followed.
  if (path === "/discover/search")
    return {
      ...pageMeta("Search events, places and people", "Search public events, venues, communities, organizers, artists and cities on Meet-Date-Party.", path, undefined, "website", "/og/page/discover"),
      ...NOINDEX_FOLLOW,
    };
  // Posts from other sites ("From around the web"): never indexed here, the originals are the pages to find.
  if (path === "/discover/web")
    return {
      ...pageMeta("From around the web", "Public posts about concerts, parties, festivals, food and going out from other sites, each with its source and a link to the original.", path, undefined, "website", "/og/page/discover"),
      ...NOINDEX_FOLLOW,
    };
  // Videos play for members only, so there is nothing here for a search engine to show.
  if (path === "/videos")
    return { ...pageMeta(LISTINGS.videos[0], LISTINGS.videos[1], path, undefined, "website", "/og/page/videos"), ...NOINDEX_FOLLOW };
  if (!slug && LISTINGS[head])
    return pageMeta(LISTINGS[head][0], LISTINGS[head][1], path, undefined, "website", `/og/page/${head}`);
  if (!slug || extra || NON_ENTITY.has(slug)) return null;
  if (head === "events") {
    const e = await loadEvent(slug);
    if (!e) return MISSING;
    if (!isIndexableEvent(e))
      // The page title is readable by anyone with the address: name only what a visitor may open.
      return {
        title: "Event",
        ...NOINDEX,
      };
    const title = { absolute: eventTitle(e) };
    const ended = (e.endsAt ?? e.startsAt) <= new Date();
    const desc = clip((ended ? "Ended · " : "") + eventMetaDescription(e, await eventDescription(e)), 154);
    const meta = pageMeta(
      title,
      desc,
      `/events/${e.slug}`,
      httpsImage(e.imageUrl),
      "article",
      `/og/event/${e.slug}`,
    );
    return !eligibleEvent(e) ? { ...meta, ...NOINDEX_FOLLOW } : meta;
  }
  if (head === "venues") {
    const v = await loadVenue(slug);
    if (!v) return MISSING;
    if (v.adultOnly || v.status !== "ACTIVE")
      return { title: v.adultOnly ? "Venue" : v.name, ...NOINDEX };
    const name = tidyName(v.name);
    const kind = humanize(v.category);
    const title = fitTitle(
      name.toLowerCase().includes(v.city.name.toLowerCase()) ? `${name} — ${kind}` : `${name} — ${kind} in ${v.city.name}`,
      `${name}, ${v.city.name}`,
      name,
    );
    const desc = clip(venueDescription(v), 154);
    const meta = pageMeta(
      title,
      desc,
      `/venues/${v.slug}`,
      httpsImage(v.imageUrl),
      "website",
      `/og/venue/${v.slug}`,
    );
    return isThinVenue(v) ? { ...meta, ...NOINDEX_FOLLOW } : meta;
  }
  if (head === "cities") {
    const c = await loadCity(slug);
    if (!c) return MISSING;
    // "Things to do in <city> this week" belongs to /things-to-do/<city>; this page targets the city guide.
    const month = monthYear(new Date(), c.timezone);
    const title = fitTitle(
      `${c.name} events, nightlife and venues: ${month}`,
      `${c.name} events and venues, ${month}`,
      `${c.name} events, ${month}`,
      `${c.name} events and venues`,
    );
    const n = (x: number) => x.toLocaleString("en-GB");
    const desc = clip(
      `${n(c._count.events)} upcoming event${c._count.events === 1 ? "" : "s"} and ${n(c._count.venues)} venue${c._count.venues === 1 ? "" : "s"} in ${c.name}, ${c.country.name}: parties, concerts, meetups, bars and clubs, with dates, addresses and opening hours.`,
      154,
    );
    const meta = pageMeta(
      title,
      desc,
      `/cities/${c.slug}`,
      undefined,
      "website",
      `/og/city/${c.slug}`,
    );
    return isThinHub(c._count.events, await cityMinEvents()) ? { ...meta, ...NOINDEX_FOLLOW } : meta;
  }
  if (head === "communities") {
    const m = await loadCommunity(slug);
    if (!m) return MISSING;
    if (m.removed || m.visibility !== "PUBLIC")
      return { title: "Community", ...NOINDEX };
    const facts = `${m.name}: a ${humanize(m.category).toLowerCase()} community${m.city ? ` in ${m.city.name}` : ""} on ${SITE_NAME}.`;
    const own = m.description.replace(/\s+/g, " ").trim();
    // A one-line description says too little in a search result: add the plain facts.
    const desc = clip(own.length >= 70 ? own : own ? `${own.replace(/[.!?]?$/, (end) => end || ".")} ${facts}` : facts, 154);
    return pageMeta(
      fitTitle(
        m.city && !m.name.includes(m.city.name) ? `${m.name} — ${m.city.name} community` : `${m.name} community`,
        m.name,
      ),
      desc,
      `/communities/${m.slug}`,
      undefined,
      "website",
      `/og/community/${m.slug}`,
    );
  }
  if (head === "organizers" || head === "artists") {
    const o = head === "organizers" ? await loadOrganizer(slug) : await loadArtist(slug);
    if (!o) return MISSING;
    const name = tidyName(o.name) || o.name;
    const n = o.events.length;
    const cities = [...new Set(o.events.map((e) => e.city.name))].slice(0, 3);
    const next = o.events[0];
    const desc = clip(
      n
        ? `Upcoming events ${head === "organizers" ? "by" : "with"} ${name}${cities.length ? ` in ${cities.join(", ")}` : ""}: ${n}${n >= 20 ? "+" : ""} listed, next ${next.title} on ${shortDate(next.startsAt, next.timezone)}. Dates, venues and tickets.`
        : (o.bio || `${name} on ${SITE_NAME}. No upcoming events are listed right now.`),
      154,
    );
    const meta = pageMeta(
      fitTitle(
        head === "organizers" ? `${name} events and tickets` : `${name}: upcoming shows and tickets`,
        head === "organizers" ? `${name} events` : `${name} live`,
        name,
      ),
      desc,
      `/${head}/${o.slug}`,
      undefined,
      "website",
      `/og/${head === "organizers" ? "organizer" : "artist"}/${o.slug}`,
    );
    // A profile with no upcoming events is thin: kept out of the index, links still followed.
    return n ? meta : { ...meta, ...NOINDEX_FOLLOW };
  }
  return null;
}

// ── JSON-LD ──
export function organizationJsonLd() {
  const url = siteUrl();
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": url + "/#website",
      url: url + "/",
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": url + "/#organization" },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: url + "/discover/search?q={search_term_string}",
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": url + "/#organization",
      name: SITE_NAME,
      url: url + "/",
      logo: { "@type": "ImageObject", url: url + "/icon.png", width: 512, height: 512 },
      image: url + "/icon.png",
      description: SITE_DESCRIPTION,
      areaServed: "Worldwide",
      email: CONTACT_EMAIL,
      sameAs: [LINKEDIN_URL],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: CONTACT_EMAIL,
        availableLanguage: ["English"],
      },
    },
  ];
}

const postal = (
  street: string,
  city: { name: string; countryCode: string },
) => ({
  "@type": "PostalAddress",
  ...(street ? { streetAddress: street } : {}),
  addressLocality: city.name,
  addressCountry: city.countryCode,
});
const geo = (lat: number | null | undefined, lng: number | null | undefined) =>
  lat != null && lng != null
    ? { geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng } }
    : {};

type Crumb = [name: string, path: string];
/** schema.org BreadcrumbList: Home › … › current page. */
export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [["Home", "/"] as Crumb, ...crumbs].map(
      ([name, path], i) => ({
        "@type": "ListItem",
        position: i + 1,
        name,
        item: absUrl(path),
      }),
    ),
  };
}

type SourceInfo = {
  name: string;
  license: string;
  licenseUrl: string;
  attribution: string;
} | null;
/**
 * The WebPage node that carries data-source attribution. Imported listings (OpenStreetMap is ODbL, which requires
 * attribution; feeds and APIs often require a credit line) say where the data comes from and under which licence.
 */
function webPageNode(
  path: string,
  name: string,
  aboutId: string,
  credit: { attribution: string; externalUrl?: string; source: SourceInfo },
) {
  const url = absUrl(path);
  const creditText = credit.attribution || credit.source?.attribution || "";
  const license = httpsImage(credit.source?.licenseUrl);
  const basedOn = httpsImage(credit.externalUrl);
  return {
    "@type": "WebPage",
    "@id": url + "#webpage",
    url,
    name,
    inLanguage: "en",
    isPartOf: { "@id": siteUrl() + "/#website" },
    // Only mainEntity: Google expands every @id reference into its own rich-result item, so about + mainEntity
    // made the Rich Results Test report the same Event twice.
    mainEntity: { "@id": aboutId },
    breadcrumb: { "@id": url + "#breadcrumb" },
    ...(creditText ? { creditText } : {}),
    ...(license ? { license } : {}),
    ...(basedOn ? { isBasedOn: basedOn } : {}),
    ...(credit.source && (creditText || license)
      ? {
          sourceOrganization: {
            "@type": "Organization",
            name: credit.source.name,
          },
        }
      : {}),
  };
}

const graph = (...nodes: object[]) => ({
  "@context": "https://schema.org",
  "@graph": nodes,
});

/** Event page JSON-LD: Event (with Place location and offers) + WebPage (attribution) + BreadcrumbList. */
export function eventJsonLd(e: SeoEvent, description?: string) {
  const path = `/events/${e.slug}`;
  const url = absUrl(path);
  const id = url + "#event";
  const place = e.venue?.name || e.venueName || e.city.name;
  // Listing photo first; the dynamic 1200x630 card (src/app/og) otherwise, so every Event has an image.
  // Listing photo (size unknown) plus the 1200x630 card, so Google always has an image at least 1200px wide.
  const images = [httpsImage(e.imageUrl), absUrl(`/og/event/${e.slug}`)].filter(Boolean) as string[];
  const offerUrl = httpsImage(e.ticketUrl) || httpsImage(e.externalUrl) || url;
  const base = {
    url: offerUrl,
    ...(e.status === "CANCELED" || (e.endsAt ?? e.startsAt) < new Date()
      ? { availability: "https://schema.org/Discontinued" }
      : {}),
  };
  const offers = !e.currency ? undefined : e.isFree
    ? { "@type": "Offer", price: "0", priceCurrency: e.currency, ...base }
    : e.priceMinCents != null && e.priceMinCents >= 0
      ? e.priceMaxCents != null && e.priceMaxCents > e.priceMinCents
        ? {
            "@type": "AggregateOffer",
            lowPrice: money(e.priceMinCents),
            highPrice: money(e.priceMaxCents),
            priceCurrency: e.currency,
            ...base,
          }
        : {
            "@type": "Offer",
            price: money(e.priceMinCents),
            priceCurrency: e.currency,
            ...base,
          }
      : undefined;
  const event = {
    "@type": "Event",
    "@id": id,
    name: e.title,
    url,
    startDate: isAllDay(e) ? calendarDates(e).start : isoWithOffset(e.startsAt, e.timezone),
    ...(e.endsAt && e.endsAt > e.startsAt ? { endDate: isAllDay(e) ? isoWithOffset(new Date(+e.endsAt - 1), e.timezone).slice(0, 10) : isoWithOffset(e.endsAt, e.timezone) } : {}),
    eventStatus:
      e.status === "CANCELED"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: tidyName(place),
      ...(e.venue && !e.venue.adultOnly
        ? {
            "@id": absUrl(`/venues/${e.venue.slug}`) + "#place",
            url: absUrl(`/venues/${e.venue.slug}`),
          }
        : {}),
      address: postal("", e.city),

    },
    image: images,
    description: clip(plainEventText(description ?? (e.description || `${humanize(e.category)} in ${e.city.name}`)), 500),
    ...(e.isFree ? { isAccessibleForFree: true } : {}),
    ...(e.organizer
      ? {
          organizer: {
            "@type": "Organization",
            name: e.organizer.name,
            url:
              httpsImage(e.organizer.website) ||
              absUrl(`/organizers/${e.organizer.slug}`),
          },
        }
      : {}),
    ...(e.artists.length
      ? {
          performer: e.artists.map(({ artist }) => ({
            "@type": "PerformingGroup",
            name: artist.name,
            url: absUrl(`/artists/${artist.slug}`),
          })),
        }
      : {}),
    ...(offers ? { offers } : {}),
  };
  const crumbs: Crumb[] = [
    ["Cities", "/cities"],
    [e.city.name, `/cities/${e.city.slug}`],
    [e.title, path],
  ];
  return graph(
    event,
    webPageNode(path, e.title, id, {
      attribution: e.attribution,
      externalUrl: e.externalUrl,
      source: e.source,
    }),
    { ...breadcrumbJsonLd(crumbs), "@id": url + "#breadcrumb" },
  );
}

type SeoVenue = NonNullable<Awaited<ReturnType<typeof loadVenue>>>;
const VENUE_TYPES: Record<string, string> = {
  RESTAURANT: "Restaurant",
  BAR: "BarOrPub",
  PUB: "BarOrPub",
  ROOFTOP_BAR: "BarOrPub",
  LOUNGE: "BarOrPub",
  NIGHTCLUB: "NightClub",
  BEACH_CLUB: "NightClub",
  MUSIC_VENUE: "MusicVenue",
  CONCERT_HALL: "MusicVenue",
  CAFE: "CafeOrCoffeeShop",
  HOTEL: "Hotel",
  COWORKING: "LocalBusiness",
  STARTUP_HUB: "LocalBusiness",
  EVENT_SPACE: "EventVenue",
};
/** Venue page JSON-LD: Place/LocalBusiness subtype + WebPage (attribution) + BreadcrumbList. */
export function venueJsonLd(v: SeoVenue) {
  const name = tidyName(v.name);
  const path = `/venues/${v.slug}`;
  const url = absUrl(path);
  const id = url + "#place";
  const image = httpsImage(v.imageUrl);
  const business = {
    "@type": VENUE_TYPES[v.category] ?? "LocalBusiness",
    "@id": id,
    name,
    url,
    description: clip(venueDescription(v), 500),
    address: postal(v.address, v.city),
    ...geo(v.lat, v.lng),
    ...(image ? { image } : {}),
    ...(httpsImage(v.website) ? { sameAs: [v.website] } : {}),
    ...(v.phone ? { telephone: v.phone } : {}),
    ...(v.priceLevel
      ? { priceRange: "€".repeat(Math.min(4, Math.max(1, v.priceLevel))) }
      : {}),
    ...(v.ratingCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(v.ratingAvg.toFixed(1)),
            reviewCount: v.ratingCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    // Upcoming events are linked in the page, not nested here: nested Event stubs (no location/image) showed up as
    // incomplete Event items in Search Console.
  };
  const crumbs: Crumb[] = [
    ["Cities", "/cities"],
    [v.city.name, `/cities/${v.city.slug}`],
    [name, path],
  ];
  return graph(
    business,
    webPageNode(path, name, id, {
      attribution: v.attribution,
      source: v.source,
    }),
    { ...breadcrumbJsonLd(crumbs), "@id": url + "#breadcrumb" },
  );
}

type SeoCity = NonNullable<Awaited<ReturnType<typeof loadCity>>>;
/** City page JSON-LD: City place + ItemList of upcoming events + BreadcrumbList. */
export function cityJsonLd(c: SeoCity) {
  const path = `/cities/${c.slug}`;
  const url = absUrl(path);
  const id = url + "#city";
  return graph(
    {
      "@type": "City",
      "@id": id,
      name: c.name,
      url,
      address: {
        "@type": "PostalAddress",
        addressLocality: c.name,
        addressCountry: c.countryCode,
      },
      containedInPlace: { "@type": "Country", name: c.country.name },
      ...geo(c.lat, c.lng),
    },
    {
      "@type": "CollectionPage",
      "@id": url + "#webpage",
      url,
      name: `Things to do in ${c.name}`,
      about: { "@id": id },
      isPartOf: { "@id": siteUrl() + "/#website" },
      breadcrumb: { "@id": url + "#breadcrumb" },
      ...(c.events.length
        ? {
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: c.events.length,
              itemListElement: c.events.map((e, i) => ({
                "@type": "ListItem",
                position: i + 1,
                url: absUrl(`/events/${e.slug}`),
                name: e.title,
              })),
            },
          }
        : {}),
    },
    {
      ...breadcrumbJsonLd([
        ["Cities", "/cities"],
        [c.name, path],
      ]),
      "@id": url + "#breadcrumb",
    },
  );
}

/** Serialize JSON-LD for a <script> tag; `<` is escaped so data can never close the tag. */
export const jsonLd = (data: unknown) =>
  JSON.stringify(data).replace(/</g, "\\u003c");

type SeoProfile = NonNullable<Awaited<ReturnType<typeof loadOrganizer>>> | NonNullable<Awaited<ReturnType<typeof loadArtist>>>;
/** Organizer / artist page JSON-LD: Organization or Person + ItemList of upcoming event pages + BreadcrumbList. */
export function profileJsonLd(kind: "organizers" | "artists", o: SeoProfile) {
  const path = `/${kind}/${o.slug}`;
  const url = absUrl(path);
  const id = url + (kind === "organizers" ? "#organization" : "#performer");
  const website = "website" in o ? httpsImage(o.website) : undefined;
  const name = tidyName(o.name) || o.name;
  return graph(
    {
      "@type": kind === "organizers" ? "Organization" : "PerformingGroup",
      "@id": id,
      name,
      url,
      ...(o.bio ? { description: clip(o.bio, 500) } : {}),
      ...(website ? { sameAs: [website] } : {}),
      ...("genres" in o && o.genres.length ? { genre: o.genres } : {}),
    },
    {
      "@type": "ProfilePage",
      "@id": url + "#webpage",
      url,
      name,
      inLanguage: "en",
      isPartOf: { "@id": siteUrl() + "/#website" },
      mainEntity: { "@id": id },
      breadcrumb: { "@id": url + "#breadcrumb" },
      ...(o.events.length
        ? {
            hasPart: {
              "@type": "ItemList",
              numberOfItems: o.events.length,
              itemListElement: o.events.map((e, i) => ({
                "@type": "ListItem",
                position: i + 1,
                url: absUrl(`/events/${e.slug}`),
                name: e.title,
              })),
            },
          }
        : {}),
    },
    {
      ...breadcrumbJsonLd([
        [kind === "organizers" ? "Organizers" : "Artists", `/${kind}`],
        [name, path],
      ]),
      "@id": url + "#breadcrumb",
    },
  );
}

/** ItemList JSON-LD for a listing page (/events, /venues ...): the first items it shows, as links. */
export function listingJsonLd(path: string, name: string, items: { name: string; path: string }[]) {
  const url = absUrl(path);
  return graph(
    {
      "@type": "CollectionPage",
      "@id": url + "#webpage",
      url,
      name,
      isPartOf: { "@id": siteUrl() + "/#website" },
      breadcrumb: { "@id": url + "#breadcrumb" },
      ...(items.length
        ? {
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: items.length,
              itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, url: absUrl(x.path), name: x.name })),
            },
          }
        : {}),
    },
    { ...breadcrumbJsonLd([[name, path]]), "@id": url + "#breadcrumb" },
  );
}

/** Public community page JSON-LD: the page, the group it is about and the way back. No member names. */
export function communityJsonLd(m: { slug: string; name: string; description: string; city: { name: string } | null }) {
  const path = `/communities/${m.slug}`;
  const url = absUrl(path);
  return graph(
    {
      "@type": "CollectionPage",
      "@id": url + "#webpage",
      url,
      name: m.name,
      ...(m.description ? { description: clip(m.description, 500) } : {}),
      inLanguage: "en",
      isPartOf: { "@id": siteUrl() + "/#website" },
      about: { "@type": "Organization", "@id": url + "#group", name: m.name, url, ...(m.city ? { areaServed: m.city.name } : {}) },
      breadcrumb: { "@id": url + "#breadcrumb" },
    },
    { ...breadcrumbJsonLd([["Communities", "/communities"], [m.name, path]]), "@id": url + "#breadcrumb" },
  );
}
