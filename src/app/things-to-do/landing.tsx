// Shared metadata and view for /things-to-do/<city> and /things-to-do/<city>/<topic>. Everything on the page is
// derived from the listings (counts, dates, venue names): no generated prose and nothing invented.
import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EventCard } from "@/components/ui/event-card";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import { cityCoverPath, readCredit } from "@/lib/media/covers";
import { Pill } from "@/components/ui/pill";
import { Card, CardTitle } from "@/components/ui/card";
import { absUrl, breadcrumbJsonLd, jsonLd, siteUrl, SITE_NAME } from "@/lib/seo";
import { MIN_ITEMS, TONIGHT, TOPICS, thingsToDoHref, topicBySlug } from "@/lib/things-to-do";
import {
  landingCounts,
  loadLandingCity,
  loadLandingEvents,
  neighbourCities,
  windows,
  type LandingCity,
  type LandingEvent,
  type Windows,
} from "@/lib/things-to-do-server";

export type LandingParams = { city: string; topic?: string };

const fmt = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  }
};
const dayMonth = (d: Date, tz: string) => fmt(d, tz, { day: "numeric", month: "short" });
const range = (a: Date, b: Date, tz: string) => {
  const last = new Date(b.getTime() - 1);
  const ya = fmt(a, tz, { year: "numeric" });
  const yb = fmt(last, tz, { year: "numeric" });
  return `${dayMonth(a, tz)}${ya !== yb ? ` ${ya}` : ""} – ${dayMonth(last, tz)} ${yb}`;
};

type Resolved = {
  city: LandingCity;
  topic: string | null;
  events: LandingEvent[];
  w: Windows;
  heading: string;
  /** "concerts and gigs" / "events" */
  noun: string;
  path: string;
  dates: string;
  /** All matching events (the list itself is capped). */
  total: number;
};

/** Load and validate a landing page. Unknown topic or city → 404; a non-canonical city slug → 308 to the canonical URL. */
export async function resolveLanding(p: LandingParams): Promise<Resolved> {
  const topic = p.topic ?? null;
  const t = topic && topic !== TONIGHT ? topicBySlug(topic) : null;
  if (topic && topic !== TONIGHT && !t) notFound();
  const city = await loadLandingCity(p.city);
  if (!city) notFound();
  if (city.slug !== p.city) permanentRedirect(thingsToDoHref(city.slug, topic));
  const events = await loadLandingEvents(city.slug, topic);
  const c = (await landingCounts().catch(() => null))?.get(city.slug);
  const counted = c ? (topic === TONIGHT ? c.today : t ? (c.topics[t.slug] ?? 0) : c.week) : 0;
  const w = windows(city.timezone);
  const tz = city.timezone;
  const end = topic === TONIGHT ? w.todayEnd : t ? w.monthEnd : w.weekEnd;
  const heading =
    topic === TONIGHT
      ? `Things to do in ${city.name} today`
      : t
        ? `${t.label} in ${city.name}`
        : `Things to do in ${city.name} this week`;
  return {
    city,
    topic,
    events,
    w,
    heading,
    noun: t ? t.noun : "events",
    path: thingsToDoHref(city.slug, topic),
    total: Math.max(counted, events.length),
    dates: topic === TONIGHT ? fmt(w.now, tz, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : range(w.now, end, tz),
  };
}

export function ogImagePath(path: string) {
  return `/og/landing${path.slice("/things-to-do".length)}`;
}

export async function landingMetadata(p: LandingParams): Promise<Metadata> {
  const r = await resolveLanding(p);
  const n = r.total;
  const title = `${r.heading} (${r.dates})`;
  const description =
    n > 0
      ? `${n} upcoming ${r.noun} in ${r.city.name}, ${r.city.country.name} for ${r.dates}${r.events[0] ? `, starting with ${r.events[0].title}` : ""}. See dates and venues, and find people to go with.`
      : `Upcoming ${r.noun} in ${r.city.name}, ${r.city.country.name} for ${r.dates}.`;
  const image = { url: ogImagePath(r.path), width: 1200, height: 630, alt: r.heading };
  return {
    title,
    description: description.length > 160 ? description.slice(0, 157).replace(/\s+\S*$/, "") + "…" : description,
    alternates: { canonical: r.path },
    // Thin pages stay out of the index but still pass link equity.
    ...(n < MIN_ITEMS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: r.path, type: "website", siteName: SITE_NAME, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

type Section = { id: string; title: string; events: LandingEvent[] };
function sections(r: Resolved): Section[] {
  const { w, events } = r;
  // Multi-day events that began before today (exhibitions, markets) go last, under "Ongoing".
  const ongoing = events.filter((e) => e.startsAt < w.todayStart);
  const today = events.filter((e) => e.startsAt >= w.todayStart && e.startsAt < w.todayEnd);
  if (r.topic === TONIGHT) return [{ id: "today", title: "Today", events: today }];
  const rest = events.filter((e) => e.startsAt >= w.todayEnd);
  const weekend = rest.filter((e) => e.startsAt >= w.weekendStart && e.startsAt < w.weekendEnd);
  const week = rest.filter((e) => !weekend.includes(e) && e.startsAt < w.weekEnd);
  const later = rest.filter((e) => !weekend.includes(e) && e.startsAt >= w.weekEnd);
  return [
    { id: "today", title: "Today", events: today },
    { id: "weekend", title: "This weekend", events: weekend },
    { id: "next-7-days", title: "Next 7 days", events: week },
    { id: "later", title: "Later this month", events: later },
    { id: "ongoing", title: "Ongoing", events: ongoing },
  ].filter((s) => s.events.length > 0);
}

function intro(r: Resolved, secs: Section[]) {
  const n = r.total;
  if (n === 0) return `There are no upcoming ${r.noun} listed in ${r.city.name} for ${r.dates} yet.`;
  const venues = new Set(r.events.map((e) => e.venue?.name || e.venueName).filter(Boolean));
  const free = r.events.filter((e) => e.isFree).length;
  const count = (id: string) => secs.find((s) => s.id === id)?.events.length ?? 0;
  const parts = [
    `${n} ${n === 1 && r.noun === "events" ? "event" : r.noun} in ${r.city.name}, ${r.city.country.name} for ${r.dates}`,
    venues.size > 1 ? ` at ${venues.size} venues` : "",
    ". ",
    r.topic !== TONIGHT && count("today") ? `${count("today")} ${count("today") === 1 ? "starts" : "start"} today` : "",
    r.topic !== TONIGHT && count("today") && count("weekend") ? " and " : "",
    r.topic !== TONIGHT && count("weekend") ? `${count("weekend")} this weekend` : "",
    r.topic !== TONIGHT && (count("today") || count("weekend")) ? ". " : "",
    free ? `${free} ${free === 1 ? "is" : "are"} free. ` : "",
  ];
  return parts.join("").trim();
}

const PER_SECTION = 24;
const Ld = ({ data }: { data: unknown }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;

export async function LandingPage({ params }: { params: LandingParams }) {
  const r = await resolveLanding(params);
  const { city, topic } = r;
  const secs = sections(r);
  const t = topic && topic !== TONIGHT ? topicBySlug(topic) : null;
  const counts = (await landingCounts().catch(() => null))?.get(city.slug);
  const neighbours = await neighbourCities(city).catch(() => []);
  const topicLinks = TOPICS.filter((x) => (counts?.topics[x.slug] ?? 0) >= MIN_ITEMS && x.slug !== topic);
  // Same topic elsewhere: neighbours whose own topic page qualifies.
  const all = await landingCounts().catch(() => null);
  const sameTopicElsewhere = t
    ? neighbours.filter((c) => (all?.get(c.slug)?.topics[t.slug] ?? 0) >= MIN_ITEMS)
    : topic === TONIGHT
      ? neighbours.filter((c) => (all?.get(c.slug)?.today ?? 0) >= MIN_ITEMS)
      : neighbours;

  const url = absUrl(r.path);
  const crumbs: [string, string][] = [
    ["Things to do", "/things-to-do"],
    [city.name, thingsToDoHref(city.slug)],
    ...(topic ? [[t ? t.label : "Today", r.path] as [string, string]] : []),
  ];
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": url + "#webpage",
        url,
        name: r.heading,
        inLanguage: "en",
        isPartOf: { "@id": siteUrl() + "/#website" },
        breadcrumb: { "@id": url + "#breadcrumb" },
        mainEntity: { "@id": url + "#list" },
      },
      {
        "@type": "ItemList",
        "@id": url + "#list",
        numberOfItems: Math.min(r.events.length, 50),
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement: r.events.slice(0, 50).map((e, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absUrl(`/events/${e.slug}`),
          name: e.title,
        })),
      },
      { ...breadcrumbJsonLd(crumbs), "@id": url + "#breadcrumb" },
    ],
  };

  return (
    <>
      <Ld data={ld} />
      <nav className="ttd-crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          {crumbs.map(([name, path], i) => (
            <li key={path}>{i === crumbs.length - 1 ? <span aria-current="page">{name}</span> : <Link href={path}>{name}</Link>}</li>
          ))}
        </ol>
      </nav>
      {(() => {
        const credit = readCredit(city.imageCredit);
        const photo = city.imageUrl && credit ? city.imageUrl : "";
        return (
          <figure className="ttd-hero">
            <RemoteImg className="ttd-hero__img" src={photo || cityCoverPath(city.slug)} alt={photo ? city.name : `Illustration: ${city.name}`} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
            <CoverCredit ai={!photo} credit={credit} />
          </figure>
        );
      })()}
      <header className="ttd-head">
        <p className="ttd-kicker">
          {city.name}, {city.country.name} · {r.dates}
        </p>
        <h1>{r.heading}</h1>
        <p className="ttd-intro">{intro(r, secs)}</p>
        <nav aria-label={`Topics in ${city.name}`} className="ttd-pills">
          <Pill size="sm" href={thingsToDoHref(city.slug)} active={!topic}>
            This week{counts ? ` · ${counts.week}` : ""}
          </Pill>
          {(counts?.today ?? 0) >= MIN_ITEMS || topic === TONIGHT ? (
            <Pill size="sm" href={thingsToDoHref(city.slug, TONIGHT)} active={topic === TONIGHT}>
              Today{counts ? ` · ${counts.today}` : ""}
            </Pill>
          ) : null}
          {t ? (
            <Pill size="sm" href={r.path} active>
              {t.label} · {r.total}
            </Pill>
          ) : null}
          {topicLinks.map((x) => (
            <Pill key={x.slug} size="sm" href={thingsToDoHref(city.slug, x.slug)}>
              {x.label} · {counts?.topics[x.slug]}
            </Pill>
          ))}
        </nav>
      </header>

      {secs.length === 0 ? (
        <Card pad className="ttd-empty">
          <p>
            Nothing is listed here yet. <Link href={`/cities/${city.slug}`}>See everything in {city.name}</Link> or{" "}
            <Link href="/events/new">add an event</Link>.
          </p>
        </Card>
      ) : (
        secs.map((s) => (
          <section key={s.id} className="ttd-section" aria-labelledby={`ttd-${s.id}`}>
            <h2 id={`ttd-${s.id}`}>
              {s.title} <span className="ttd-count">{s.events.length}</span>
            </h2>
            <ul className="ttd-grid">
              {s.events.slice(0, PER_SECTION).map((e) => (
                <li key={e.slug}>
                  <EventCard
                    event={{
                      href: `/events/${e.slug}`,
                      title: e.title,
                      startsAt: e.startsAt.toISOString(),
                      timezone: e.timezone || city.timezone,
                      imageUrl: e.imageUrl || null,
                      category: e.category,
                      venue: e.venue?.name || e.venueName || null,
                    }}
                  />
                </li>
              ))}
            </ul>
            {s.events.length > PER_SECTION ? (
              <p className="ttd-more">
                <Link className="ui-btn ui-btn--secondary ui-btn--sm" href={`/cities/${city.slug}`}>
                  See all events in {city.name}
                </Link>
              </p>
            ) : null}
          </section>
        ))
      )}

      <div className="ttd-links">
        <Card pad>
          <CardTitle action={{ label: `All of ${city.name}`, href: `/cities/${city.slug}` }}>More in {city.name}</CardTitle>
          <ul className="ttd-linklist">
            {topic ? (
              <li>
                <Link href={thingsToDoHref(city.slug)}>Things to do in {city.name} this week</Link>
              </li>
            ) : null}
            {TOPICS.filter((x) => x.slug !== topic && (counts?.topics[x.slug] ?? 0) >= MIN_ITEMS).map((x) => (
              <li key={x.slug}>
                <Link href={thingsToDoHref(city.slug, x.slug)}>
                  {x.label} in {city.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href={`/cities/${city.slug}`}>Venues and communities in {city.name}</Link>
            </li>
          </ul>
        </Card>
        {sameTopicElsewhere.length ? (
          <Card pad>
            <CardTitle>{t ? `${t.label} in nearby cities` : topic === TONIGHT ? "Today in nearby cities" : "Nearby cities"}</CardTitle>
            <ul className="ttd-linklist">
              {sameTopicElsewhere.map((c) => (
                <li key={c.slug}>
                  <Link href={thingsToDoHref(c.slug, topic)}>
                    {t ? `${t.label} in ${c.name}` : topic === TONIGHT ? `Today in ${c.name}` : `Things to do in ${c.name}`}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </>
  );
}
