// "Date and outing ideas" (/ideas, /ideas/<city>): a fixed catalogue of evergreen ideas that is matched to the real
// upcoming events and venues of a city. Client-safe and deterministic: no database, no AI, nothing invented. An idea
// without a real listing behind it is never shown on a city page. Loader: src/lib/ideas-server.ts.
import type { EventCategory } from "@/lib/discovery/taxonomy";

export const MOODS = [
  { slug: "first-date", label: "First date", hint: "Easy to talk, easy to leave" },
  { slug: "cheap", label: "Cheap", hint: "Free, or from 15 or less in the local currency" },
  { slug: "rainy-day", label: "Rainy day", hint: "Usually indoors" },
  { slug: "group", label: "Group outing", hint: "Works for four or more" },
  { slug: "after-work", label: "After work", hint: "Weekdays from 17:00" },
] as const;
export type Mood = (typeof MOODS)[number]["slug"];
export const isMood = (v: unknown): v is Mood => MOODS.some((m) => m.slug === v);

export const WHENS = [
  { slug: "any", label: "Any day" },
  { slug: "today", label: "Today" },
  { slug: "weekend", label: "This weekend" },
] as const;
export type When = (typeof WHENS)[number]["slug"];
export const isWhen = (v: unknown): v is When => WHENS.some((w) => w.slug === v);

export type IdeaTemplate = {
  id: string;
  title: string;
  blurb: string;
  /** Drawing from components/artwork/scenes.tsx. */
  art: string;
  /** Moods that hold for the whole idea. "cheap", "rainy-day" and "after-work" come from each listing's own facts. */
  moods: Extract<Mood, "first-date" | "group">[];
  eventCategories?: EventCategory[];
  /** The event title must contain one of these words. */
  titleWords?: string[];
  venueCategories?: VenueKind[];
  /** Only events that carry this fact. */
  needs?: "free" | "after-work";
  /** Where the idea leads without a city: an existing public listing page. */
  browse: string;
};

/** Venue categories an idea may suggest. Adult venues, hotels and coworking spaces are left out on purpose. */
export const VENUE_KINDS = [
  "CAFE", "RESTAURANT", "BAR", "PUB", "LOUNGE", "ROOFTOP_BAR", "BEACH_CLUB", "NIGHTCLUB", "MUSIC_VENUE", "CONCERT_HALL",
] as const;
export type VenueKind = (typeof VENUE_KINDS)[number];

/** Event categories that never become an idea: 18+, invitation-style, work, school and children's events. */
export const EXCLUDED_CATEGORIES: EventCategory[] = ["adult", "private-party", "college", "corporate", "business", "conference", "family"];

export const IDEAS: IdeaTemplate[] = [
  {
    id: "comedy", title: "Laugh at a comedy night", art: "NIGHTLIFE", moods: ["first-date", "group"],
    blurb: "The show does the talking, and you have something to discuss afterwards.",
    eventCategories: ["theatre", "nightlife", "social"],
    titleWords: ["comedy", "comedi", "comédie", "comedia", "stand-up", "standup", "stand up", "humour", "humor", "kabarett", "impro"],
    browse: "/events?category=theatre",
  },
  {
    id: "coffee", title: "Meet for coffee, then take a walk", art: "SOCIAL", moods: ["first-date"],
    blurb: "Short, public and relaxed. Stay for a second cup if it goes well.",
    venueCategories: ["CAFE"], browse: "/venues",
  },
  {
    id: "live-music", title: "Catch a live gig", art: "MUSIC", moods: ["first-date", "group"],
    blurb: "Pick an act neither of you knows and swap favourites on the way home.",
    eventCategories: ["concert", "festival"], venueCategories: ["MUSIC_VENUE", "CONCERT_HALL"], browse: "/events?category=concert",
  },
  {
    id: "exhibition", title: "See an exhibition together", art: "ARTS", moods: ["first-date"],
    blurb: "Walk at your own pace, then each pick the one piece you would take home.",
    eventCategories: ["art"], browse: "/events?category=art",
  },
  {
    id: "workshop", title: "Make something in a workshop", art: "OTHER", moods: ["first-date", "group"],
    blurb: "Busy hands make easy conversation, and you leave with a souvenir.",
    eventCategories: ["workshop"], browse: "/events?category=workshop",
  },
  {
    id: "taste", title: "Try something new to eat", art: "FOOD", moods: ["first-date", "group"],
    blurb: "Order different dishes and share, or follow a tasting or a street food market.",
    eventCategories: ["food-drink", "social-dinner"], venueCategories: ["RESTAURANT"], browse: "/events?category=food-drink",
  },
  {
    id: "film", title: "Film night, then talk about it", art: "ARTS", moods: ["first-date", "group"],
    blurb: "Leave time for a drink afterwards: the talk is the best part.",
    eventCategories: ["film"], browse: "/events?category=film",
  },
  {
    id: "stage", title: "Go to the theatre or a dance show", art: "ARTS", moods: ["first-date"],
    blurb: "An evening with a beginning, an interval and an end. Dress up a little.",
    eventCategories: ["theatre"], browse: "/events?category=theatre",
  },
  {
    id: "drinks", title: "Meet for a drink", art: "FOOD", moods: ["first-date", "group"],
    blurb: "Agree on one place to start, and let the evening decide the second.",
    venueCategories: ["BAR", "PUB", "LOUNGE"], browse: "/venues",
  },
  {
    id: "rooftop", title: "Drinks with a view", art: "TRAVEL", moods: ["first-date", "group"],
    blurb: "Check the weather and go for sunset.",
    venueCategories: ["ROOFTOP_BAR", "BEACH_CLUB"], browse: "/nightlife",
  },
  {
    id: "dancing", title: "Go dancing", art: "NIGHTLIFE", moods: ["group"],
    blurb: "Set a meeting point and agree how everyone gets home before you go in.",
    eventCategories: ["techno", "dj-night", "nightlife"], venueCategories: ["NIGHTCLUB"], browse: "/nightlife",
  },
  {
    id: "sport", title: "Watch a match or join in", art: "SPORTS", moods: ["group"],
    blurb: "Pick a side, even if you only learned the rules on the way there.",
    eventCategories: ["sports"], browse: "/events?category=sports",
  },
  {
    id: "festival", title: "Wander through a festival or fair", art: "TRAVEL", moods: ["first-date", "group"],
    blurb: "Plenty to look at, and no need to plan every hour.",
    eventCategories: ["cultural-festival"], browse: "/events?category=cultural-festival",
  },
  {
    id: "meetup", title: "Meet new people at a social", art: "SOCIAL", moods: ["group"],
    blurb: "Bring a friend and agree to each talk to one stranger.",
    eventCategories: ["social", "travel", "lgbtq", "networking"], browse: "/events?category=social",
  },
  {
    id: "singles", title: "Try a singles event", art: "DATING", moods: ["group"],
    blurb: "Everyone there is open to meeting someone. Go with a friend for moral support.",
    eventCategories: ["singles", "speed-dating"], browse: "/events?category=singles",
  },
  {
    id: "free", title: "Do something that costs nothing", art: "OTHER", moods: ["group"],
    blurb: "Free entry, according to the organizer. Check the listing before you go.",
    needs: "free", browse: "/events?free=1",
  },
  {
    id: "after-work", title: "Go straight from work", art: "CORPORATE", moods: ["group"],
    blurb: "Starts early enough that nobody goes home first.",
    needs: "after-work", browse: "/events",
  },
];

// ── listings ──
export type IdeaListing = {
  type: "event" | "venue";
  id: string;
  href: string;
  title: string;
  /** "Fri 8 Jan, 19:30 · The Basement Stage" or "Café · 3 Example Street". */
  detail: string;
  /** "Free", "From €12", or "" when the price is not known. */
  price: string;
  moods: Mood[];
  /** Timeframes an event falls in; places are open any day, so they carry none. */
  when: When[];
};
export type Idea = Pick<IdeaTemplate, "id" | "title" | "blurb" | "art" | "moods"> & { listings: IdeaListing[] };

export type IdeaEvent = {
  id: string;
  slug: string;
  title: string;
  category: string;
  startsAt: Date;
  endsAt: Date | null;
  timezone: string;
  place: string;
  isFree: boolean;
  priceMinCents: number | null;
  currency: string;
};
export type IdeaVenue = { id: string; slug: string; name: string; category: string; address: string; priceLevel: number | null };
export type IdeaWindows = { now: Date; todayEnd: Date; weekendStart: Date; weekendEnd: Date };

const CHEAP_CENTS = 1500;
const INDOOR_EVENTS = new Set(["film", "theatre", "workshop", "art"]);
const OPEN_AIR_VENUES = new Set(["ROOFTOP_BAR", "BEACH_CLUB"]);
const EVENING_VENUES = new Set(["BAR", "PUB", "LOUNGE", "ROOFTOP_BAR", "RESTAURANT"]);
const VENUE_LABELS: Record<string, string> = {
  CAFE: "Café", RESTAURANT: "Restaurant", BAR: "Bar", PUB: "Pub", LOUNGE: "Lounge", ROOFTOP_BAR: "Rooftop bar",
  BEACH_CLUB: "Beach club", NIGHTCLUB: "Nightclub", MUSIC_VENUE: "Music venue", CONCERT_HALL: "Concert hall",
};

function local(d: Date, tz: string, o: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  }
}
/** Monday to Friday, starting from 17:00 up to 20:59 local time. */
export function isAfterWork(startsAt: Date, tz: string) {
  const day = local(startsAt, tz, { weekday: "short" });
  const hour = Number(local(startsAt, tz, { hour: "2-digit", hourCycle: "h23" }));
  return day !== "Sat" && day !== "Sun" && hour >= 17 && hour < 21;
}
export function priceLabel(e: Pick<IdeaEvent, "isFree" | "priceMinCents" | "currency">) {
  if (e.isFree) return "Free";
  if (!e.priceMinCents || e.priceMinCents <= 0) return "";
  const n = e.priceMinCents / 100;
  try {
    return "From " + new Intl.NumberFormat("en-GB", { style: "currency", currency: e.currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
  } catch {
    return `From ${n} ${e.currency}`;
  }
}

export function eventListing(e: IdeaEvent, w: IdeaWindows): IdeaListing {
  const ongoing = e.startsAt < w.now;
  const end = e.endsAt ?? e.startsAt;
  const moods: Mood[] = [];
  if (e.isFree || (e.priceMinCents !== null && e.priceMinCents > 0 && e.priceMinCents <= CHEAP_CENTS)) moods.push("cheap");
  if (INDOOR_EVENTS.has(e.category)) moods.push("rainy-day");
  if (!ongoing && isAfterWork(e.startsAt, e.timezone)) moods.push("after-work");
  const when: When[] = [];
  if (e.startsAt < w.todayEnd) when.push("today");
  if (e.startsAt < w.weekendEnd && (e.startsAt >= w.weekendStart || end > w.weekendStart)) when.push("weekend");
  const date = ongoing
    ? `On now until ${local(end, e.timezone, { weekday: "short", day: "numeric", month: "short" })}`
    : local(e.startsAt, e.timezone, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return {
    type: "event", id: e.id, href: `/events/${e.slug}`, title: e.title,
    detail: [date, e.place].filter(Boolean).join(" · "), price: priceLabel(e), moods, when,
  };
}
export function venueListing(v: IdeaVenue): IdeaListing {
  const moods: Mood[] = [];
  if (v.priceLevel === 1) moods.push("cheap");
  if (!OPEN_AIR_VENUES.has(v.category)) moods.push("rainy-day");
  if (EVENING_VENUES.has(v.category)) moods.push("after-work");
  return {
    type: "venue", id: v.id, href: `/venues/${v.slug}`, title: v.name,
    detail: [VENUE_LABELS[v.category] ?? "Place", v.address].filter(Boolean).join(" · "), price: "", moods, when: [],
  };
}

const MAX_EVENTS = 8;
const MAX_VENUES = 4;
/** Listings shown per card; the rest are there so every filter has something to show. */
export const SHOWN_LISTINGS = 3;

function matches(t: IdeaTemplate, e: IdeaEvent, l: IdeaListing) {
  if ((EXCLUDED_CATEGORIES as string[]).includes(e.category)) return false;
  if (t.needs === "free") return e.isFree;
  if (t.needs === "after-work") return l.moods.includes("after-work");
  if (!t.eventCategories?.includes(e.category as EventCategory)) return false;
  if (!t.titleWords) return true;
  const title = e.title.toLowerCase();
  return t.titleWords.some((w) => title.includes(w));
}

/** Up to `max` listings in date order, but always including one for each filter that has any. */
function varied(listings: IdeaListing[], max: number) {
  const facts: ((l: IdeaListing) => boolean)[] = [
    (l) => l.when.includes("today"),
    (l) => l.when.includes("weekend"),
    (l) => l.moods.includes("cheap"),
    (l) => l.moods.includes("after-work"),
  ];
  const keep = new Set<IdeaListing>();
  for (const f of facts) {
    const hit = listings.find(f);
    if (hit) keep.add(hit);
  }
  for (const l of listings) {
    if (keep.size >= max) break;
    keep.add(l);
  }
  return listings.filter((l) => keep.has(l));
}

/** Matches the catalogue to a city's listings. `events` must be in date order. Ideas with no real listing drop out. */
export function buildIdeas(events: IdeaEvent[], venues: IdeaVenue[], w: IdeaWindows): Idea[] {
  const pairs = events.map((e) => [e, eventListing(e, w)] as const);
  const used = new Set<string>();
  const out: Idea[] = [];
  for (const t of IDEAS) {
    const hits = pairs.filter(([e, l]) => matches(t, e, l)).map(([, l]) => l);
    // The fact-based ideas at the end prefer listings that no earlier idea shows.
    const fresh = hits.filter((l) => !used.has(l.id));
    const evs = varied(fresh.length >= SHOWN_LISTINGS ? fresh : hits, MAX_EVENTS);
    evs.forEach((l) => used.add(l.id));
    const places = t.venueCategories
      ? t.venueCategories.flatMap((c) => venues.filter((v) => v.category === c)).slice(0, MAX_VENUES).map(venueListing)
      : [];
    if (evs.length + places.length === 0) continue;
    out.push({ id: t.id, title: t.title, blurb: t.blurb, art: t.art, moods: t.moods, listings: [...evs, ...places] });
  }
  return out;
}

/** The ideas and listings left for a mood and a day. Runs in the browser. */
export function filterIdeas(ideas: Idea[], mood: Mood | null, when: When = "any"): Idea[] {
  return ideas.flatMap((i) => {
    let ls = i.listings;
    if (when !== "any") ls = ls.filter((l) => l.type === "venue" || l.when.includes(when));
    if (mood === "first-date" || mood === "group") {
      if (!i.moods.includes(mood)) return [];
    } else if (mood) ls = ls.filter((l) => l.moods.includes(mood));
    return ls.length ? [{ ...i, listings: ls }] : [];
  });
}

/** What a card shows: events first, but keep one place when there is room for it. */
export function shownListings(i: Idea) {
  const evs = i.listings.filter((l) => l.type === "event");
  const places = i.listings.filter((l) => l.type === "venue");
  const n = places.length ? Math.max(SHOWN_LISTINGS - 1, SHOWN_LISTINGS - places.length) : SHOWN_LISTINGS;
  const head = evs.slice(0, n);
  return [...head, ...places.slice(0, SHOWN_LISTINGS - head.length)];
}

/** Opens the outing form with the idea's first listing filled in (src/components/discovery/outing/outing-form.tsx). */
export function planHref(i: Pick<Idea, "title">, listing: IdeaListing | undefined, citySlug: string) {
  const p = new URLSearchParams();
  if (listing?.type === "event") p.set("event", listing.id);
  else {
    if (listing) p.set("venue", listing.href.slice("/venues/".length));
    p.set("title", i.title);
    p.set("city", citySlug);
  }
  return `/go-together/new?${p}`;
}

// ── which cities get an indexable page ──
export const IDEA_DAYS = 14;
export const MIN_IDEA_EVENTS = 5;
export const MIN_IDEAS = 6;
export type IdeaCityCounts = { events: Record<string, number>; free: number; venues: Record<string, number> };
export function ideaCityStats(c: IdeaCityCounts) {
  const allowed = Object.entries(c.events).filter(([k]) => !(EXCLUDED_CATEGORIES as string[]).includes(k));
  const events = allowed.reduce((n, [, v]) => n + v, 0);
  const venues = VENUE_KINDS.reduce((n, k) => n + (c.venues[k] ?? 0), 0);
  // Title-word and after-work ideas need the listings themselves, so they are not counted: the number is a minimum.
  const ideas = IDEAS.filter((t) => {
    if (t.needs === "free") return c.free > 0;
    if (t.needs || t.titleWords) return false;
    return !!t.eventCategories?.some((k) => c.events[k]) || !!t.venueCategories?.some((k) => c.venues[k]);
  }).length;
  return { events, venues, ideas, ready: events >= MIN_IDEA_EVENTS && ideas >= MIN_IDEAS };
}

export const ideasHref = (citySlug?: string | null) => (citySlug ? `/ideas/${citySlug}` : "/ideas");
