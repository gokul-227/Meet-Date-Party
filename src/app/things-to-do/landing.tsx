import { isAllDay, timeNotGiven, longRunning } from "@/lib/all-day";
// Shared metadata and view for /things-to-do/<city> and /things-to-do/<city>/<topic>. Everything on the page is
// derived from the listings (counts, dates, venue names): no generated prose and nothing invented.
import Link from "./guide-link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EventCard } from "@/components/ui/event-card";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import { cityCoverPath, readCredit } from "@/lib/media/covers";
import { Card, CardTitle } from "@/components/ui/card";
import { JoinCard } from "@/components/auth-gate";
import { absUrl, breadcrumbJsonLd, clip, fitTitle, monthYear, jsonLd, siteUrl, SITE_NAME } from "@/lib/seo";
import { TEXT, cityLang, guideLanguages, localHref } from "@/lib/things-to-do-local";
import { tidyName } from "@/lib/seo-descriptions";
import { archiveHref } from "@/lib/event-archive";
import { ideasHref } from "@/lib/ideas";
import { ideaCityMap } from "@/lib/ideas-server";
import { HUB_MIN_ITEMS, INDEX_MIN_ITEMS, MIN_ITEMS, TONIGHT, TOPICS, WEEKEND, isPseudoTopic, thingsToDoHref, topicBySlug, whenPhrase } from "@/lib/things-to-do";
import {
  cityHubs,
  landingCount,
  landingCounts,
  loadLandingCity,
  loadLandingEvents,
  neighbourCities,
  windows,
  type LandingCity,
  type LandingEvent,
  type Windows,
} from "@/lib/things-to-do-server";

export type LandingParams = { city: string; topic?: string; when?: string };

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
  /** Timeframe of a topic × timeframe hub (tonight / this-weekend), else null. */
  when: string | null;
  /** The timeframe the page covers: when, or the pseudo-topic itself. */
  span: string | null;
  /** Index threshold for this page. */
  min: number;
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
  const when = p.when ?? null;
  const t = topic && !isPseudoTopic(topic) ? topicBySlug(topic) : null;
  if (topic && !isPseudoTopic(topic) && !t) notFound();
  // Hubs combine a real topic with a timeframe: /things-to-do/berlin-de/concerts/this-weekend.
  if (when && (!t || !isPseudoTopic(when))) notFound();
  const city = await loadLandingCity(p.city);
  if (!city) notFound();
  if (city.slug !== p.city) permanentRedirect(thingsToDoHref(city.slug, topic, when));
  const events = await loadLandingEvents(city.slug, topic, when);
  const c = (await landingCounts().catch(() => null))?.get(city.slug);
  const counted = landingCount(c, topic, when);
  const w = windows(city.timezone);
  const tz = city.timezone;
  const span = when ?? (isPseudoTopic(topic) ? topic : null);
  const end = span === TONIGHT ? w.todayEnd : span === WEEKEND ? w.weekendEnd : t ? w.monthEnd : w.weekEnd;
  const heading =
    t && when
      ? `${t.label} in ${city.name} ${whenPhrase(when)}`
      : topic === TONIGHT
      ? `Things to do in ${city.name} today`
      : topic === WEEKEND
        ? `Things to do in ${city.name} this weekend`
        : t
          ? `${t.label} in ${city.name}`
          : `Things to do in ${city.name} this week`;
  return {
    city,
    topic,
    when,
    span,
    min: when ? HUB_MIN_ITEMS : INDEX_MIN_ITEMS,
    events,
    w,
    heading,
    noun: t ? t.noun : "events",
    path: thingsToDoHref(city.slug, topic, when),
    total: Math.max(counted, events.length),
    dates:
      span === TONIGHT
        ? fmt(w.now, tz, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
        : range(span === WEEKEND ? w.weekendStart : w.now, end, tz),
  };
}

export function ogImagePath(path: string) {
  return `/og/landing${path.slice("/things-to-do".length)}`;
}

export async function landingMetadata(p: LandingParams): Promise<Metadata> {
  const r = await resolveLanding(p);
  const n = r.total;
  const t = r.topic && !isPseudoTopic(r.topic) ? topicBySlug(r.topic) : null;
  const short = r.span === TONIGHT ? "" : range(r.span === WEEKEND ? r.w.weekendStart : r.w.now, r.span === WEEKEND ? r.w.weekendEnd : t ? r.w.monthEnd : r.w.weekEnd, r.city.timezone).replace(/ \d{4}$/, "");
  const name = r.city.name;
  const month = monthYear(r.w.now, r.city.timezone);
  // Titles follow how people search: "things to do in X this weekend", "X events tonight", "concerts in X",
  // "free events in X today", "nightlife in X this weekend".
  const titleObj =
    t && r.when
      ? r.when === WEEKEND
        ? fitTitle(`${t.label} in ${name} this weekend (${short})`, `${t.label} in ${name} this weekend`, `${name} weekend · ${t.label}`)
        : fitTitle(`${t.label} in ${name} today and tonight`, `${t.label} in ${name} today`, `${name} today · ${t.label}`)
      : r.topic === TONIGHT
      ? fitTitle(`${name} events tonight: things to do today`, `${name} events tonight`, `Tonight in ${name}`)
      : r.topic === WEEKEND
        ? fitTitle(`Things to do in ${name} this weekend (${short})`, `Things to do in ${name} this weekend`, `${name} this weekend`)
        : t
          ? fitTitle(
              t.slug === "concerts" ? `Concerts in ${name}: ${month} gigs` : `${t.label} in ${name}: ${month}`,
              `${t.label} in ${name}, ${month}`,
              `${t.label} in ${name}`,
            )
          : fitTitle(`Things to do in ${name} this week (${short})`, `Things to do in ${name} this week`, `${name} this week`);
  const title = titleObj.absolute.replace(` | ${SITE_NAME}`, "");
  const rawDescription =
    n > 0
      ? `${n} upcoming ${r.noun} in ${r.city.name}, ${r.city.country.name} for ${r.dates}${r.events[0] ? `, starting with ${r.events[0].title}` : ""}. See dates and venues, and find people to go with.`
      : `Upcoming ${r.noun} in ${r.city.name}, ${r.city.country.name} for ${r.dates}.`;
  const description = clip(rawDescription, 154);
  const image = { url: ogImagePath(r.path), width: 1200, height: 630, alt: r.heading };
  return {
    title: titleObj,
    description,
    alternates: { canonical: r.path, languages: (!r.when && guideLanguages(r.city, r.topic, r.path)) || undefined },
    // Thin pages stay out of the index but still pass link equity.
    ...(n < r.min ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: r.path, type: "website", siteName: SITE_NAME, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

type Section = { id: string; title: string; events: LandingEvent[] };
export function sections(r: Resolved): Section[] {
  const { w } = r;
  // Long-running events (over 14 days) and events that began before today go last, under "Ongoing".
  const ongoing = r.events.filter(e => longRunning(e) || e.startsAt < w.todayStart);
  const events = r.events.filter(e => !ongoing.includes(e));
  const extra = ongoing.length ? [{ id: "ongoing", title: "Ongoing", events: ongoing }] : [];
  const today = events.filter((e) => e.startsAt >= w.todayStart && e.startsAt < w.todayEnd);
  if (r.span === TONIGHT) return [{ id: "today", title: "Today", events: today }, ...extra];
  if (r.span === WEEKEND) {
    const byDay = new Map<string, LandingEvent[]>();
    for (const e of events) {
      const day = fmt(e.startsAt < w.weekendStart ? w.weekendStart : e.startsAt, r.city.timezone, { weekday: "long", day: "numeric", month: "long" });
      byDay.set(day, [...(byDay.get(day) ?? []), e]);
    }
    return [...byDay.entries()].map(([day, evs], i) => ({ id: `day-${i}`, title: day, events: evs })).concat(extra);
  }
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

function intro(r: Resolved, secs: Section[], topicCounts?: Record<string, number>) {
  const n = r.total;
  if (n === 0) return `There are no upcoming ${r.noun} listed in ${r.city.name} for ${r.dates} yet.`;
  const venues = new Set(r.events.map((e) => tidyName(e.venue?.name || e.venueName || "")).filter(Boolean));
  // Busiest venues and the biggest topics: facts from the listings that make each city page different.
  const perVenue = new Map<string, number>();
  for (const e of r.events) {
    const v = tidyName(e.venue?.name || e.venueName || "");
    if (v) perVenue.set(v, (perVenue.get(v) ?? 0) + 1);
  }
  const busiest = [...perVenue.entries()].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const bigTopics =
    r.topic && !isPseudoTopic(r.topic)
      ? []
      : TOPICS.map((x) => [x, topicCounts?.[x.slug] ?? 0] as const)
          .filter(([, k]) => k >= MIN_ITEMS)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3);
  const extra = [
    busiest.length ? `Busiest venues: ${busiest.map(([v, k]) => `${v} (${k})`).join(", ")}. ` : "",
    bigTopics.length ? `Over the next 30 days the most listed are ${bigTopics.map(([x, k]) => `${x.noun} (${k})`).join(", ")}. ` : "",
  ].join("");
  const free = r.events.filter((e) => e.isFree).length;
  const count = (id: string) => secs.find((s) => s.id === id)?.events.length ?? 0;
  const parts = [
    `${n} ${n === 1 && r.noun === "events" ? "event" : r.noun} in ${r.city.name}, ${r.city.country.name} for ${r.dates}`,
    venues.size > 1 ? ` at ${venues.size} venues` : "",
    ". ",
    !r.span && count("today") ? `${count("today")} ${count("today") === 1 ? "starts" : "start"} today` : "",
    !r.span && count("today") && count("weekend") ? " and " : "",
    !r.span && count("weekend") ? `${count("weekend")} this weekend` : "",
    !r.span && (count("today") || count("weekend")) ? ". " : "",
    free && r.topic !== "free" ? `${free} ${free === 1 ? "is" : "are"} free. ` : "",
    extra,
  ];
  return parts.join("").trim();
}

const PER_SECTION = 24;
const Ld = ({ data }: { data: unknown }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;

export async function LandingPage({ params }: { params: LandingParams }) {
  const r = await resolveLanding(params);
  const { city, topic } = r;
  const local = cityLang(city);
  const secs = sections(r).filter((section) => section.events.length);
  const t = topic && !isPseudoTopic(topic) ? topicBySlug(topic) : null;
  const counts = (await landingCounts().catch(() => null))?.get(city.slug);
  const neighbours = await neighbourCities(city).catch(() => []);
  const topicLinks = TOPICS.filter((x) => (counts?.topics[x.slug] ?? 0) >= MIN_ITEMS && x.slug !== topic);
  // Topic × timeframe hubs with enough events: linked from every page of the city (crawl path to the hubs).
  const hubs = cityHubs(counts).filter((h) => !(h.topic.slug === topic && h.when === r.when));
  const hasIdeas = !!(await ideaCityMap().catch(() => null))?.get(city.slug)?.ready;
  const when = r.when;
  // Same topic elsewhere: neighbours whose own topic page qualifies.
  const all = await landingCounts().catch(() => null);
  const sameTopicElsewhere = t && when
    ? neighbours.filter((c) => landingCount(all?.get(c.slug), t.slug, when) >= HUB_MIN_ITEMS)
    : t
    ? neighbours.filter((c) => (all?.get(c.slug)?.topics[t.slug] ?? 0) >= MIN_ITEMS)
    : topic === TONIGHT
      ? neighbours.filter((c) => (all?.get(c.slug)?.today ?? 0) >= MIN_ITEMS)
      : topic === WEEKEND
        ? neighbours.filter((c) => (all?.get(c.slug)?.weekend ?? 0) >= MIN_ITEMS)
        : neighbours;

  const url = absUrl(r.path);
  const crumbs: [string, string][] = [
    ["Things to do", "/things-to-do"],
    [city.name, thingsToDoHref(city.slug)],
    ...(topic ? [[t ? t.label : topic === WEEKEND ? "This weekend" : "Today", thingsToDoHref(city.slug, topic)] as [string, string]] : []),
    ...(when ? [[when === WEEKEND ? "This weekend" : "Today", r.path] as [string, string]] : []),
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
      <div className="ttd-overview">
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
          {secs.length > 1 && (
            <nav aria-label="Jump to dates" className="ttd-dates">
              {secs.map(({ id, title, events }) => (
                <a key={id} href={`#ttd-${id}`}>{title} · {events.length}</a>
              ))}
            </nav>
          )}
          <details className="ttd-summary">
            <summary>Local highlights</summary>
            <p className="ttd-intro">{intro(r, secs, counts?.topics)}</p>
          </details>
          {local && !when ? <p><Link href={localHref(local, city.slug, topic)} hrefLang={local} lang={local}>{TEXT[local].language}</Link></p> : null}
          <Link className="ttd-primary" href={archiveHref(city.slug, t?.slug)}>All upcoming {t?.noun ?? "events"}</Link>
        </header>
      </div>
      <nav aria-label={`Topics in ${city.name}`} className="ttd-pills">
        <Link href={thingsToDoHref(city.slug)} aria-current={!topic ? "page" : undefined}>
          This week{counts ? ` · ${counts.week}` : ""}
        </Link>
        {(counts?.today ?? 0) >= MIN_ITEMS || topic === TONIGHT ? (
          <Link href={thingsToDoHref(city.slug, TONIGHT)} aria-current={topic === TONIGHT ? "page" : undefined}>
            Today{counts ? ` · ${counts.today}` : ""}
          </Link>
        ) : null}
        {(counts?.weekend ?? 0) >= MIN_ITEMS || topic === WEEKEND ? (
          <Link href={thingsToDoHref(city.slug, WEEKEND)} aria-current={topic === WEEKEND ? "page" : undefined}>
            This weekend{counts ? ` · ${counts.weekend}` : ""}
          </Link>
        ) : null}
        {t ? (
          <Link href={r.path} aria-current="page">
            {t.label} · {r.total}
          </Link>
        ) : null}
        {topicLinks.map((x) => (
          <Link key={x.slug} href={thingsToDoHref(city.slug, x.slug)}>
            {x.label} · {counts?.topics[x.slug]}
          </Link>
        ))}
      </nav>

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
                      allDay: isAllDay(e), timeNotGiven: timeNotGiven(e), startsAt: e.startsAt.toISOString(),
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
                <Link className="ui-btn ui-btn--secondary ui-btn--sm" href={archiveHref(city.slug, t ? t.slug : null)}>
                  See all {t ? t.noun : "events"} in {city.name}
                </Link>
              </p>
            ) : null}
          </section>
        ))
      )}

      <JoinCard />
      <div className="ttd-links">
        <Card pad>
          <CardTitle action={{ label: `All of ${city.name}`, href: `/cities/${city.slug}` }}>More in {city.name}</CardTitle>
          <ul className="ttd-linklist">
            <li>
              <Link href={archiveHref(city.slug, t ? t.slug : null)}>{t ? `All upcoming ${t.noun} in ${city.name}` : `All upcoming events in ${city.name}`}</Link>
            </li>
            {t ? (
              <li>
                <Link href={archiveHref(city.slug)}>All upcoming events in {city.name}</Link>
              </li>
            ) : null}
            {topic ? (
              <li>
                <Link href={thingsToDoHref(city.slug)}>Things to do in {city.name} this week</Link>
              </li>
            ) : null}
            {when ? (
              <li>
                <Link href={thingsToDoHref(city.slug, topic)}>All {t?.noun} in {city.name}</Link>
              </li>
            ) : null}
            {hubs.slice(0, 12).map((h) => (
              <li key={h.topic.slug + h.when}>
                <Link href={thingsToDoHref(city.slug, h.topic.slug, h.when)}>
                  {h.topic.label} in {city.name} {whenPhrase(h.when)}
                </Link>
              </li>
            ))}
            {TOPICS.filter((x) => x.slug !== topic && (counts?.topics[x.slug] ?? 0) >= MIN_ITEMS).map((x) => (
              <li key={x.slug}>
                <Link href={thingsToDoHref(city.slug, x.slug)}>
                  {x.label} in {city.name}
                </Link>
              </li>
            ))}
            {hasIdeas ? (
              <li>
                <Link href={ideasHref(city.slug)}>Date and outing ideas in {city.name}</Link>
              </li>
            ) : null}
            <li>
              <Link href={`/cities/${city.slug}`}>Venues and communities in {city.name}</Link>
            </li>
          </ul>
        </Card>
        {sameTopicElsewhere.length ? (
          <Card pad>
            <CardTitle>{t && when ? `${t.label} ${whenPhrase(when)} in nearby cities` : t ? `${t.label} in nearby cities` : topic === TONIGHT ? "Today in nearby cities" : topic === WEEKEND ? "This weekend in nearby cities" : "Nearby cities"}</CardTitle>
            <ul className="ttd-linklist">
              {sameTopicElsewhere.map((c) => (
                <li key={c.slug}>
                  <Link href={thingsToDoHref(c.slug, topic, when)}>
                    {t && when ? `${t.label} in ${c.name} ${whenPhrase(when)}` : t ? `${t.label} in ${c.name}` : topic === TONIGHT ? `Today in ${c.name}` : topic === WEEKEND ? `This weekend in ${c.name}` : `Things to do in ${c.name}`}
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
