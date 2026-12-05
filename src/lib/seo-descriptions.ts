// Factual fallback descriptions for events and venues that arrive without one (about a third of events and most
// venues). Every sentence is built from fields we hold: category, venue, address, city, date, price, organizer,
// line-up, opening hours, rating and counts. Nothing is invented or embellished, and no marketing claims are made.
// Client-safe (no database): callers pass the facts in.

const human = (s: string) =>
  s
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();

/** Strip stray leading punctuation some imports leave on names (",Wow Space" → "Wow Space"). */
export const tidyName = (s: string) => s.replace(/^[^\p{L}\p{N}"'(¡¿]+/u, "").replace(/\s+/g, " ").trim() || s.trim();

const fmt = (d: Date, timeZone: string, o: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  }
};

const CURRENCY: Record<string, string> = { EUR: "€", GBP: "£", USD: "$", CAD: "CA$", AUD: "A$", CHF: "CHF ", JPY: "¥" };
const amount = (cents: number, currency: string) => {
  const sym = CURRENCY[currency] ?? `${currency} `;
  const v = cents / 100;
  return sym + (Number.isInteger(v) ? String(v) : v.toFixed(2));
};

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export type EventFacts = {
  title: string;
  category: string;
  startsAt: Date;
  endsAt?: Date | null;
  timezone: string;
  venueName?: string | null;
  address?: string | null;
  neighbourhood?: string | null;
  city: string;
  country?: string | null;
  isFree?: boolean;
  priceMinCents?: number | null;
  priceMaxCents?: number | null;
  currency?: string | null;
  organizer?: string | null;
  artists?: string[];
  status?: string;
  /** Other upcoming events of the same topic in the city (next 30 days), e.g. 14 → "14 more … in Berlin". */
  similar?: { count: number; noun: string } | null;
};

/** One short factual paragraph about an event. */
export function eventAutoDescription(f: EventFacts): string {
  const tz = f.timezone || "UTC";
  const cat = human(f.category) || "event";
  const kind = /event|night|festival|show|party|meetup|class|workshop|screening|exhibition|market|concert/.test(cat) ? cat : `${cat} event`;
  const where = [f.venueName ? tidyName(f.venueName) : "", f.neighbourhood || ""].filter(Boolean).join(", ");
  const place = `${where ? `at ${where} ` : ""}in ${f.city}${f.country ? `, ${f.country}` : ""}`;
  const day = fmt(f.startsAt, tz, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = fmt(f.startsAt, tz, { hour: "2-digit", minute: "2-digit", hour12: false });
  let when = `on ${day} at ${time}`;
  if (f.endsAt && f.endsAt > f.startsAt) {
    const sameDay = fmt(f.endsAt, tz, { day: "numeric", month: "numeric", year: "numeric" }) === fmt(f.startsAt, tz, { day: "numeric", month: "numeric", year: "numeric" });
    when += sameDay
      ? `, until ${fmt(f.endsAt, tz, { hour: "2-digit", minute: "2-digit", hour12: false })}`
      : `, running until ${fmt(f.endsAt, tz, { weekday: "long", day: "numeric", month: "long" })}`;
  }
  const out = [`${f.title} is ${article(kind)} ${kind} ${place} ${when}.`];
  if (f.status === "CANCELED") out.push("The organizer has cancelled it.");
  if (f.address) out.push(`Address: ${f.address.replace(/\s+/g, " ").trim()}.`);
  if (f.isFree) out.push("Entry is free.");
  else if (f.priceMinCents != null && f.currency) {
    out.push(
      f.priceMaxCents != null && f.priceMaxCents > f.priceMinCents
        ? `Tickets cost ${amount(f.priceMinCents, f.currency)} to ${amount(f.priceMaxCents, f.currency)}.`
        : `Tickets cost ${amount(f.priceMinCents, f.currency)}.`,
    );
  }
  if (f.artists?.length) out.push(`Line-up: ${list(f.artists.slice(0, 6))}.`);
  if (f.organizer) out.push(`Organised by ${f.organizer}.`);
  if (f.similar && f.similar.count > 0) out.push(`${f.similar.count} more ${f.similar.noun} are listed in ${f.city} over the next 30 days.`);
  return out.join(" ");
}

export type VenueFacts = {
  name: string;
  category: string;
  address?: string | null;
  neighbourhood?: string | null;
  city: string;
  country?: string | null;
  openingHours?: string | null;
  priceLevel?: number | null;
  ratingAvg?: number | null;
  ratingCount?: number | null;
  upcomingEvents?: number;
  nextEvent?: { title: string; startsAt: Date; timezone: string } | null;
};

/** One short factual paragraph about a venue. */
export function venueAutoDescription(f: VenueFacts): string {
  const kind = human(f.category) || "venue";
  const area = f.neighbourhood ? ` in ${f.neighbourhood},` : "";
  const out = [`${tidyName(f.name)} is ${article(kind)} ${kind}${area} in ${f.city}${f.country ? `, ${f.country}` : ""}${f.address ? `, at ${f.address.replace(/\s+/g, " ").trim()}` : ""}.`];
  if (f.openingHours) out.push(`Listed opening hours: ${f.openingHours}.`);
  if (f.priceLevel) out.push(`Price level: ${"€".repeat(Math.min(4, Math.max(1, f.priceLevel)))} of €€€€.`);
  if (f.ratingCount && f.ratingAvg) out.push(`Rated ${f.ratingAvg.toFixed(1)} out of 5 by ${f.ratingCount} ${f.ratingCount === 1 ? "visitor" : "visitors"} on Meet-Date-Party.`);
  if (f.upcomingEvents) {
    out.push(`${f.upcomingEvents} upcoming ${f.upcomingEvents === 1 ? "event is" : "events are"} listed here`);
    if (f.nextEvent) out[out.length - 1] += `; the next is ${f.nextEvent.title} on ${fmt(f.nextEvent.startsAt, f.nextEvent.timezone || "UTC", { weekday: "short", day: "numeric", month: "short" })}`;
    out[out.length - 1] += ".";
  }
  return out.join(" ");
}
