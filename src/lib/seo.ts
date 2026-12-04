// Server-only SEO helpers: canonical URLs, per-route metadata, JSON-LD and loaders for the server-rendered
// summaries that crawlers see before the client discovery UI hydrates. No personal data is emitted: only
// public listing fields (events, venues, cities, communities) and the generic contact address.
import { cache } from "react";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { resolveCitySlug } from "@/lib/discovery/handlers/geo";

export const SITE_NAME = "Meet-Date-Party";
export const SITE_DESCRIPTION =
  "Discover events, nightlife, venues, communities, creators and people to go out with — anywhere in the world.";
export const CONTACT_EMAIL = "contact@meet-date-party.com";

export const siteUrl = () =>
  (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
export const absUrl = (path: string) =>
  siteUrl() + (path.startsWith("/") ? path : "/" + path);

const clip = (s: string, n = 160) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
};
const httpsImage = (u: string | null | undefined) =>
  u && /^https?:\/\//i.test(u) ? u : undefined;

export const NOINDEX: Metadata = { robots: { index: false, follow: false } };

// ── loaders (React cache: generateMetadata and the page share one query per request) ──
export const loadEvent = cache(async (slug: string) =>
  db.event.findUnique({
    where: { slug },
    select: {
      slug: true,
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
    },
  }),
);
type SeoEvent = NonNullable<Awaited<ReturnType<typeof loadEvent>>>;
export const isIndexableEvent = (e: SeoEvent) =>
  e.visibility === "PUBLIC" &&
  !e.isAdult &&
  (e.status === "PUBLISHED" || e.status === "CANCELED");

export const loadVenue = cache(async (slug: string) =>
  db.venue.findUnique({
    where: { slug },
    select: {
      slug: true,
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
      city: {
        select: {
          slug: true,
          name: true,
          countryCode: true,
          country: { select: { name: true } },
        },
      },
      events: {
        where: {
          visibility: "PUBLIC",
          status: "PUBLISHED",
          isAdult: false,
          startsAt: { gte: new Date() },
        },
        orderBy: { startsAt: "asc" },
        take: 10,
        select: { slug: true, title: true, startsAt: true, timezone: true },
      },
    },
  }),
);

export const loadCity = cache(async (input: string) => {
  const slug = await resolveCitySlug(input);
  if (!slug) return null;
  const now = new Date();
  return db.city.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      countryCode: true,
      lat: true,
      lng: true,
      timezone: true,
      country: { select: { name: true } },
      events: {
        where: {
          visibility: "PUBLIC",
          status: "PUBLISHED",
          isAdult: false,
          startsAt: { gte: now },
        },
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
      _count: {
        select: {
          events: {
            where: {
              visibility: "PUBLIC",
              status: "PUBLISHED",
              isAdult: false,
              startsAt: { gte: now },
            },
          },
          venues: { where: { status: "ACTIVE", adultOnly: false } },
        },
      },
    },
  });
});

export const loadCommunity = cache(async (slug: string) =>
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
);

// ── formatting ──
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

function pageMeta(
  title: string,
  description: string,
  path: string,
  image?: string,
  type: "website" | "article" = "website",
): Metadata {
  const images = image ? [{ url: image }] : undefined;
  return {
    title,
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

const LISTINGS: Record<string, [string, string]> = {
  discover: [
    "Discover events, places and people near you",
    "Find what is on tonight: events, nightlife, venues and communities in your city.",
  ],
  events: [
    "Events near you",
    "Browse upcoming concerts, parties, meetups and festivals in cities around the world.",
  ],
  nightlife: [
    "Nightlife guide: clubs, parties and DJs",
    "Club nights, parties, DJs and promoters — the nightlife guide for your city.",
  ],
  venues: [
    "Venues, bars, clubs and places to go",
    "Find bars, clubs, restaurants, galleries and venues, with opening hours and upcoming events.",
  ],
  communities: [
    "Communities and groups",
    "Join public communities and groups for music, startups, sports, food, travel and more.",
  ],
  cities: [
    "Cities",
    "Events, nightlife and venues in cities around the world.",
  ],
  organizers: [
    "Event organizers",
    "Event organizers and promoters and their upcoming events.",
  ],
  artists: [
    "Artists and DJs",
    "Artists and DJs and where to see them play next.",
  ],
};

/** Metadata for a public discovery route, or null when the route is not one of ours. */
export async function discoveryMetadata(
  segments: string[],
): Promise<Metadata | null> {
  const [head, slug, extra] = segments;
  const path = "/" + segments.join("/");
  if (!slug && LISTINGS[head])
    return pageMeta(LISTINGS[head][0], LISTINGS[head][1], path);
  if (!slug || extra) return null;
  if (head === "events") {
    const e = await loadEvent(slug);
    if (!e) return null;
    if (!isIndexableEvent(e))
      return { title: e.isAdult ? "Event" : e.title, ...NOINDEX };
    const place = e.venue?.name || e.venueName;
    const title = `${e.title}${place && !e.title.includes(place) ? ` at ${place}` : ""} — ${e.city.name}, ${shortDate(e.startsAt, e.timezone)}`;
    const desc = clip(
      e.description ||
        `${humanize(e.category)} in ${e.city.name}, ${e.city.country.name} on ${longDateTime(e.startsAt, e.timezone)}${place ? ` at ${place}` : ""}. Find tickets and people to go with.`,
    );
    return pageMeta(
      title,
      desc,
      `/events/${e.slug}`,
      httpsImage(e.imageUrl),
      "article",
    );
  }
  if (head === "venues") {
    const v = await loadVenue(slug);
    if (!v) return null;
    if (v.adultOnly || v.status !== "ACTIVE")
      return { title: v.adultOnly ? "Venue" : v.name, ...NOINDEX };
    const title = `${v.name} — ${humanize(v.category)} in ${v.city.name}`;
    const desc = clip(
      v.description ||
        `${v.name} is a ${humanize(v.category).toLowerCase()} in ${v.city.name}, ${v.city.country.name}${v.address ? ` (${v.address})` : ""}. Opening hours, upcoming events and reviews.`,
    );
    return pageMeta(title, desc, `/venues/${v.slug}`, httpsImage(v.imageUrl));
  }
  if (head === "cities") {
    const c = await loadCity(slug);
    if (!c) return null;
    const title = `Things to do in ${c.name}, ${c.country.name}: events, nightlife and venues`;
    const desc = clip(
      `${c._count.events} upcoming events and ${c._count.venues} venues in ${c.name}. Discover parties, concerts, meetups and places to go — and find someone to go with.`,
    );
    const meta = pageMeta(title, desc, `/cities/${c.slug}`);
    // Thin pages (no events or venues) stay out of the index.
    return c._count.events + c._count.venues > 0
      ? meta
      : { ...meta, ...NOINDEX };
  }
  if (head === "communities") {
    const m = await loadCommunity(slug);
    if (!m) return null;
    if (m.removed || m.visibility !== "PUBLIC")
      return { title: "Community", ...NOINDEX };
    const desc = clip(
      m.description ||
        `${m.name}: a ${humanize(m.category).toLowerCase()} community${m.city ? ` in ${m.city.name}` : ""} on ${SITE_NAME}.`,
    );
    return pageMeta(
      `${m.name}${m.city ? ` — ${m.city.name}` : ""}`,
      desc,
      `/communities/${m.slug}`,
    );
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
      logo: url + "/icon.svg",
      email: CONTACT_EMAIL,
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

export function eventJsonLd(e: SeoEvent) {
  const url = absUrl(`/events/${e.slug}`);
  const place = e.venue?.name || e.venueName || e.city.name;
  const image = httpsImage(e.imageUrl);
  const offerUrl = httpsImage(e.ticketUrl) || httpsImage(e.externalUrl) || url;
  const offers = e.isFree
    ? {
        "@type": "Offer",
        price: "0",
        priceCurrency: e.currency,
        availability: "https://schema.org/InStock",
        url: offerUrl,
      }
    : e.priceMinCents != null
      ? e.priceMaxCents != null && e.priceMaxCents > e.priceMinCents
        ? {
            "@type": "AggregateOffer",
            lowPrice: money(e.priceMinCents),
            highPrice: money(e.priceMaxCents),
            priceCurrency: e.currency,
            availability: "https://schema.org/InStock",
            url: offerUrl,
          }
        : {
            "@type": "Offer",
            price: money(e.priceMinCents),
            priceCurrency: e.currency,
            availability: "https://schema.org/InStock",
            url: offerUrl,
          }
      : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    url,
    startDate: e.startsAt.toISOString(),
    ...(e.endsAt ? { endDate: e.endsAt.toISOString() } : {}),
    eventStatus:
      e.status === "CANCELED"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: place,
      ...(e.venue && !e.venue.adultOnly
        ? { url: absUrl(`/venues/${e.venue.slug}`) }
        : {}),
      address: postal(e.address || e.venue?.address || "", e.city),
      ...geo(e.lat ?? e.venue?.lat, e.lng ?? e.venue?.lng),
    },
    ...(image ? { image: [image] } : {}),
    description: clip(
      e.description || `${humanize(e.category)} in ${e.city.name}`,
      500,
    ),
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
    ...(offers ? { offers } : {}),
  };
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
export function venueJsonLd(v: SeoVenue) {
  const image = httpsImage(v.imageUrl);
  return {
    "@context": "https://schema.org",
    "@type": VENUE_TYPES[v.category] ?? "LocalBusiness",
    name: v.name,
    url: absUrl(`/venues/${v.slug}`),
    ...(v.description ? { description: clip(v.description, 500) } : {}),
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
  };
}

/** Serialize JSON-LD for a <script> tag; `<` is escaped so data can never close the tag. */
export const jsonLd = (data: unknown) =>
  JSON.stringify(data).replace(/</g, "\\u003c");

/** Split sitemap ids (src/app/sitemaps/sitemap.ts), listed by the index at /sitemap.xml. */
export const SITEMAP_IDS = [
  "pages",
  "cities",
  "events",
  "venues",
  "communities",
] as const;
