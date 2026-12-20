// What each share card says (drawn by src/app/og/[...path]/route.tsx). Public listing facts only: anything private,
// adult, unlisted or unknown gets the generic card, and small counts are left out instead of shown.
import { ideaCityMap } from "@/lib/ideas-server";
import { memberText, MEMBER_COUNT_MIN } from "@/lib/official";
import { loadOutingPreview } from "@/lib/outing-preview";
import { isIndexableEvent, LISTINGS, loadArtist, loadCity, loadCommunity, loadCreatorCard, loadEvent, loadOrganizer, loadVenue, SITE_NAME } from "@/lib/seo";
import { MIN_ITEMS, TONIGHT, WEEKEND, isPseudoTopic, topicBySlug, whenPhrase } from "@/lib/things-to-do";
import { landingCount, landingCounts, loadLandingCity } from "@/lib/things-to-do-server";

/** TopicArt drawing, generated skyline (never a picture of the real place) or the friends scene. */
export type CardArt = { type: "topic"; topic: string } | { type: "skyline"; seed: string } | { type: "friends" };
export type CardDate = { month: string; day: string; weekday: string };
export type Card = { kicker: string; title: string; lines: string[]; art: CardArt; date?: CardDate; /** Seconds a shared cache may keep it. */ ttl: number };

const DAY = 86_400;
export const GENERIC: Card = { kicker: "Events, outings, communities", title: "Find things to do and people to go with", lines: [], art: { type: "friends" }, ttl: 600 };

const EVENT_TOPIC: Record<string, string> = {
  techno: "NIGHTLIFE", "dj-night": "NIGHTLIFE", nightlife: "NIGHTLIFE", concert: "MUSIC", festival: "MUSIC", "cultural-festival": "TRAVEL", "food-drink": "FOOD",
  "social-dinner": "FOOD", art: "ARTS", theatre: "ARTS", film: "ARTS", sports: "SPORTS", startup: "STARTUP", ai: "AI", developer: "DEVELOPER", hackathon: "DEVELOPER",
  networking: "CORPORATE", business: "CORPORATE", corporate: "CORPORATE", conference: "CORPORATE", singles: "DATING", "speed-dating": "DATING", social: "SOCIAL",
  community: "SOCIAL", lgbtq: "SOCIAL", travel: "TRAVEL",
};
const VENUE_TOPIC = (c: string) =>
  /CAFE|RESTAURANT|BAR|PUB|LOUNGE/.test(c) ? "FOOD" : /CLUB/.test(c) ? "NIGHTLIFE" : /MUSIC|CONCERT/.test(c) ? "MUSIC" : /GALLERY|THEAT|MUSEUM/.test(c) ? "ARTS" : "OTHER";
const topicArt = (topic = "OTHER"): CardArt => ({ type: "topic", topic });

const humanize = (s: string) => s.replace(/[_-]+/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
function fmt(d: Date, timeZone: string, o: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  }
}
export const cardDate = (d: Date, tz: string): CardDate => ({ month: fmt(d, tz, { month: "short" }), day: fmt(d, tz, { day: "numeric" }), weekday: fmt(d, tz, { weekday: "long" }) });
const time = (d: Date, tz: string) => fmt(d, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** "12 upcoming events", or a plain phrase when there are too few to count. */
export const countText = (n: number, noun: string, fallback = "Upcoming events", cap = Infinity) => (n >= MIN_ITEMS ? `${n}${n >= cap ? "+" : ""} ${noun}` : fallback);

export async function ogCard(path: string[]): Promise<Card> {
  const [kind, a, b, d] = path;
  if (kind === "join")
    return { kicker: "You are invited", title: "Find things to do, together", lines: ["Events, outings and communities. Join free."], art: { type: "friends" }, ttl: DAY };
  if (kind === "go-together")
    return { kicker: "Go together", title: "Find people to go out with", lines: ["Pick an event, start an outing, go together. Free."], art: { type: "friends" }, ttl: DAY };
  if (kind === "dating")
    return { kicker: "Dating, 18+", title: "Date people who go to the same things", lines: ["Optional, separate from your main profile, free during launch"], art: topicArt("DATING"), ttl: DAY };
  if (kind === "creator" && a) {
    const c = await loadCreatorCard(a);
    if (!c) return GENERIC;
    return { kicker: c.category ? `${c.category} creator` : "Creator", title: c.name, lines: [`@${c.username}`], art: topicArt("ARTS"), ttl: 3600 };
  }
  if (kind === "page" && a && Object.hasOwn(LISTINGS, a))
    return { kicker: SITE_NAME, title: LISTINGS[a][0], lines: [LISTINGS[a][1]], art: a === "communities" ? topicArt("SOCIAL") : a === "nightlife" ? topicArt("NIGHTLIFE") : { type: "friends" }, ttl: DAY };
  if (kind === "ideas") {
    const city = a ? await loadLandingCity(a) : null;
    if (a && !city) return GENERIC;
    if (!city) return { kicker: "Free, no account needed", title: "Date and outing ideas in your city", lines: ["Matched to real events and places"], art: topicArt("DATING"), ttl: DAY };
    const c = (await ideaCityMap()).get(city.slug);
    return {
      kicker: `${city.name}, ${city.country.name}`,
      title: `Date and outing ideas in ${city.name}`,
      lines: [c?.ready ? `Matched to ${c.events} upcoming events and local places` : "Matched to real events and places"],
      art: { type: "skyline", seed: city.slug },
      ttl: 3600,
    };
  }
  if (kind === "outing" && a) {
    const o = await loadOutingPreview(a);
    if (!o) return GENERIC;
    const tz = o.city.timezone;
    return {
      kicker: `Outing in ${o.city.name}`,
      title: o.title,
      lines: [[time(o.startsAt, tz), o.venue?.name].filter(Boolean).join(" · "), o.places > 0 ? `${o.places} of ${o.maxSize} places free` : "Full right now"],
      date: cardDate(o.startsAt, tz),
      art: o.event ? topicArt(EVENT_TOPIC[o.event.category]) : { type: "friends" },
      ttl: 600, // places fill up and plans get cancelled
    };
  }
  if (kind === "community" && a) {
    const m = await loadCommunity(a);
    if (!m || m.removed || m.visibility !== "PUBLIC") return GENERIC;
    return {
      kicker: `${humanize(m.category)} community${m.city ? ` in ${m.city.name}` : ""}`,
      title: m.name,
      lines: [m.memberCount >= MEMBER_COUNT_MIN ? memberText(m.memberCount) : "New community, open to join"],
      art: topicArt(m.category),
      ttl: 3600,
    };
  }
  if ((kind === "organizer" || kind === "artist") && a) {
    const o = kind === "organizer" ? await loadOrganizer(a) : await loadArtist(a);
    if (!o) return GENERIC;
    return { kicker: kind === "organizer" ? "Organizer" : "Artist", title: o.name, lines: [countText(o.events.length, "upcoming events", "Upcoming events", 20)], art: topicArt(kind === "artist" ? "MUSIC" : "OTHER"), ttl: DAY };
  }
  if (kind === "landing" && a) {
    const city = await loadLandingCity(a);
    if (!city) return GENERIC;
    const c = (await landingCounts()).get(city.slug);
    const t = b && !isPseudoTopic(b) ? topicBySlug(b) : null;
    const base = { kicker: `${city.name}, ${city.country.name}`, art: { type: "skyline", seed: city.slug } as const, ttl: 3600 };
    if (t && d && isPseudoTopic(d))
      return { ...base, title: `${t.label} in ${city.name} ${whenPhrase(d)}`, lines: [countText(landingCount(c, t.slug, d), `upcoming ${t.noun}`, `Upcoming ${t.noun}`)] };
    const n = b === TONIGHT ? (c?.today ?? 0) : b === WEEKEND ? (c?.weekend ?? 0) : t ? (c?.topics[t.slug] ?? 0) : (c?.week ?? 0);
    const span = b === TONIGHT ? "today" : b === WEEKEND ? "this weekend" : t ? "in the next 30 days" : "this week";
    return {
      ...base,
      title: b === TONIGHT ? `Today in ${city.name}` : b === WEEKEND ? `This weekend in ${city.name}` : t ? `${t.label} in ${city.name}` : `Things to do in ${city.name}`,
      lines: [countText(n, `upcoming ${t ? t.noun : "events"} ${span}`, t ? `Upcoming ${t.noun}` : "Upcoming events")],
    };
  }
  if (kind === "event" && a) {
    const e = await loadEvent(a);
    if (!e || !isIndexableEvent(e)) return GENERIC;
    const place = e.venue?.name || e.venueName;
    const ended = (e.endsAt ?? e.startsAt) < new Date();
    return {
      kicker: `${humanize(e.category)} in ${e.city.name}`,
      title: e.title,
      lines: [e.status === "CANCELED" ? "Cancelled" : ended ? "This event has ended" : [time(e.startsAt, e.timezone), place].filter(Boolean).join(" · ")],
      date: cardDate(e.startsAt, e.timezone),
      art: topicArt(EVENT_TOPIC[e.category]),
      ttl: 3600,
    };
  }
  if (kind === "venue" && a) {
    const v = await loadVenue(a);
    if (!v || v.adultOnly || v.status !== "ACTIVE") return GENERIC;
    return {
      kicker: `${humanize(v.category)} in ${v.city.name}`,
      title: v.name,
      lines: [countText(v.events.length, "upcoming events", v.address || v.city.country.name, 10)],
      art: topicArt(VENUE_TOPIC(v.category)),
      ttl: DAY,
    };
  }
  if (kind === "city" && a) {
    const c = await loadCity(a);
    if (!c) return GENERIC;
    const facts = [c._count.events >= MIN_ITEMS ? `${c._count.events.toLocaleString("en-GB")} upcoming events` : "", c._count.venues >= MIN_ITEMS ? `${c._count.venues.toLocaleString("en-GB")} venues` : ""].filter(Boolean);
    return { kicker: c.country.name, title: `${c.name}: events, nightlife and venues`, lines: [facts.join(" · ") || "Events, venues and communities"], art: { type: "skyline", seed: c.slug }, ttl: 3600 };
  }
  return GENERIC;
}
