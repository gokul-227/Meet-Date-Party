// "All events in <city>" (and per topic): paginated, server-rendered archive of every indexable upcoming event.
// Data: src/lib/event-archive.ts. Self-canonical pages, no rel=prev/next, plain links only.
import Link from "./guide-link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { absUrl, breadcrumbJsonLd, clip, fitTitle, jsonLd, NOINDEX_FOLLOW, siteUrl, SITE_NAME } from "@/lib/seo";
import { JoinCard } from "@/components/auth-gate";
import { tidyName } from "@/lib/seo-descriptions";
import { INDEX_MIN_ITEMS, thingsToDoHref, topicBySlug } from "@/lib/things-to-do";
import { loadLandingCity } from "@/lib/things-to-do-server";
import { ARCHIVE_PAGE_SIZE, archiveCount, archiveEvents, archiveHref, archiveTopics } from "@/lib/event-archive";

export type ArchiveParams = { city: string; topic?: string; page?: string[] };

async function resolveArchive(p: ArchiveParams) {
  const topic = p.topic ?? null;
  const t = topic ? topicBySlug(topic) : null;
  if (topic && !t) notFound();
  if (p.page && (p.page.length !== 1 || !/^[1-9]\d{0,4}$/.test(p.page[0]))) notFound();
  const page = p.page ? Number(p.page[0]) : 1;
  const city = await loadLandingCity(p.city);
  if (!city) notFound();
  // /all/1 and non-canonical city slugs: one URL per page.
  if (city.slug !== p.city || (p.page && page === 1)) permanentRedirect(archiveHref(city.slug, topic, page));
  const { total, pages } = await archiveCount(city.id, topic);
  if (page > pages) notFound();
  const label = t ? t.label : "All events";
  const heading = t ? `${t.label} in ${city.name}: all upcoming` : `All events in ${city.name}`;
  return { city, topic, t, page, pages, total, label, heading, path: archiveHref(city.slug, topic, page) };
}

export async function archiveMetadata(p: ArchiveParams): Promise<Metadata> {
  const r = await resolveArchive(p);
  const of = r.pages > 1 ? ` (page ${r.page} of ${r.pages})` : "";
  const name = r.city.name;
  const title = r.t
    ? fitTitle(`All ${r.t.noun} in ${name}${of}`, `All ${r.t.label} in ${name}${of}`, `All ${r.t.label} · ${name} · p${r.page}`)
    : fitTitle(`All upcoming events in ${name}${of}`, `All events in ${name}${of}`, `${name} events${of}`);
  const first = (r.page - 1) * ARCHIVE_PAGE_SIZE + 1;
  const last = Math.min(r.total, r.page * ARCHIVE_PAGE_SIZE);
  const rawDescription =
    r.total > 0
      ? `${r.total} upcoming ${r.t ? r.t.noun : "events"} in ${name}, ${r.city.country.name}, by date${r.pages > 1 ? ` (${first}–${last} on this page)` : ""}. Dates, venues and people to go with.`
      : `Upcoming ${r.t ? r.t.noun : "events"} in ${name}, ${r.city.country.name}.`;
  const description = clip(rawDescription, 154);
  const plain = title.absolute.replace(` | ${SITE_NAME}`, "");
  return {
    title,
    description,
    // Every page is its own canonical (Google: do not point page 2+ at page 1).
    alternates: { canonical: r.path },
    ...(r.total < INDEX_MIN_ITEMS ? NOINDEX_FOLLOW : {}),
    openGraph: { title: plain, description, url: r.path, type: "website", siteName: SITE_NAME, images: [{ url: "/og/landing", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: plain, description, images: ["/og/landing"] },
  };
}

const dayKey = (d: Date, tz: string) => {
  const o: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
  try {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  }
};
const time = (d: Date, tz: string) => {
  try {
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d);
  } catch {
    return "";
  }
};

/**
 * Page links. `full` lists every page number (the crawl path: page 1 links all pages, so each event is at most
 * 3 clicks from home); the compact pager above the list shows first, last and the pages around the current one.
 */
function Pager({ city, topic, page, pages, full }: { city: string; topic: string | null; page: number; pages: number; full?: boolean }) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => full || n === 1 || n === pages || Math.abs(n - page) <= 2);
  return (
    <nav className="ttd-pager" aria-label={full ? "All pages" : "Pages"}>
      {page > 1 ? (
        <Link className="ttd-pager__step" href={archiveHref(city, topic, page - 1)}>
          ‹ Previous
        </Link>
      ) : null}
      <ol>
        {nums.map((n, i) => (
          <li key={n} className={i > 0 && n - nums[i - 1] > 1 ? "ttd-pager__gap" : undefined}>
            {n === page ? (
              <span aria-current="page">{n}</span>
            ) : (
              <Link href={archiveHref(city, topic, n)} aria-label={`Page ${n}`}>
                {n}
              </Link>
            )}
          </li>
        ))}
      </ol>
      {page < pages ? (
        <Link className="ttd-pager__step" href={archiveHref(city, topic, page + 1)}>
          Next ›
        </Link>
      ) : null}
    </nav>
  );
}

export async function ArchivePage({ params }: { params: ArchiveParams }) {
  const r = await resolveArchive(params);
  const { city, topic, t, page, pages } = r;
  const events = await archiveEvents(city.id, topic, page);
  const topics = page === 1 && !topic ? await archiveTopics(city.id).catch(() => []) : [];
  const now = new Date();
  const onNow = events.filter((e) => e.startsAt < now && e.endsAt && e.endsAt >= now);
  const upcoming = events.filter((e) => !onNow.includes(e));
  const groups = new Map<string, typeof events>();
  for (const e of upcoming) {
    const k = dayKey(e.startsAt, e.timezone || city.timezone);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const url = absUrl(r.path);
  const crumbs: [string, string][] = [
    ["Things to do", "/things-to-do"],
    [city.name, thingsToDoHref(city.slug)],
    ...(t ? [[t.label, thingsToDoHref(city.slug, t.slug)] as [string, string]] : []),
    [t ? `All ${t.label.toLowerCase()}` : "All events", archiveHref(city.slug, topic)],
    ...(page > 1 ? [[`Page ${page}`, r.path] as [string, string]] : []),
  ];
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": url + "#webpage",
        url,
        name: r.heading + (pages > 1 ? ` (page ${page} of ${pages})` : ""),
        inLanguage: "en",
        isPartOf: { "@id": siteUrl() + "/#website" },
        breadcrumb: { "@id": url + "#breadcrumb" },
        mainEntity: { "@id": url + "#list" },
      },
      {
        "@type": "ItemList",
        "@id": url + "#list",
        numberOfItems: events.length,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement: events.map((e, i) => ({ "@type": "ListItem", position: (page - 1) * ARCHIVE_PAGE_SIZE + i + 1, url: absUrl(`/events/${e.slug}`), name: e.title })),
      },
      { ...breadcrumbJsonLd(crumbs), "@id": url + "#breadcrumb" },
    ],
  };
  const first = (page - 1) * ARCHIVE_PAGE_SIZE + 1;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className="ttd-crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          {crumbs.map(([name, path], i) => (
            <li key={path + i}>{i === crumbs.length - 1 ? <span aria-current="page">{name}</span> : <Link href={path}>{name}</Link>}</li>
          ))}
        </ol>
      </nav>
      <header className="ttd-head">
        <p className="ttd-kicker">
          {city.name}, {city.country.name}
          {pages > 1 ? ` · Page ${page} of ${pages}` : ""}
        </p>
        <h1>{r.heading}</h1>
        <p className="ttd-intro">
          {r.total === 0
            ? `No upcoming ${t ? t.noun : "events"} are listed in ${city.name} yet.`
            : `${r.total} upcoming ${t ? t.noun : r.total === 1 ? "event" : "events"} in ${city.name}, sorted by date.${pages > 1 ? ` Showing ${first}–${first + events.length - 1}.` : ""}`}{" "}
        </p>
        <Link className="ttd-primary" href={thingsToDoHref(city.slug, topic)}>{t ? `${t.label} in ${city.name} this month` : `What's on in ${city.name} this week`}</Link>
        {topics.length ? (
          <nav aria-label={`All events by topic in ${city.name}`} className="ttd-topiclinks">
            {topics.map((x) => (
              <Link key={x.topic.slug} href={archiveHref(city.slug, x.topic.slug)}>
                {x.topic.label} · {x.count}
              </Link>
            ))}
          </nav>
        ) : null}
        {t ? (
          <p className="ttd-topiclinks">
            <Link href={archiveHref(city.slug)}>All events in {city.name}</Link>
          </p>
        ) : null}
      </header>
      <JoinCard />
      <Pager city={city.slug} topic={topic} page={page} pages={pages} />
      {onNow.length > 0 && <section className="ttd-section" aria-labelledby="arc-on-now"><h2 id="arc-on-now">On now</h2><ul className="ttd-archive">{onNow.map((e) => <li key={e.slug}><time dateTime={e.startsAt.toISOString()}>{time(e.startsAt, e.timezone || city.timezone)}</time><span><Link href={`/events/${e.slug}`}>{e.title}</Link>{e.venueName ? <span className="ttd-muted"> · {tidyName(e.venueName)}</span> : null}</span></li>)}</ul></section>}
      {[...groups.entries()].map(([day, evs], i) => (
        <section key={day} className="ttd-section" aria-labelledby={`arc-${i}`}>
          <h2 id={`arc-${i}`}>{day}</h2>
          <ul className="ttd-archive">
            {evs.map((e) => {
              const venue = e.venue && !e.venue.adultOnly ? tidyName(e.venue.name) : tidyName(e.venueName);
              return (
                <li key={e.slug}>
                  <time dateTime={e.startsAt.toISOString()}>{time(e.startsAt, e.timezone || city.timezone)}</time>
                  <span>
                    <Link href={`/events/${e.slug}`}>{e.title}</Link>
                    {e.status === "CANCELED" ? <span className="ttd-muted"> · Cancelled</span> : null}
                    {venue ? (
                      <span className="ttd-muted">
                        {" · "}
                        {e.venue && !e.venue.adultOnly && e.venue.slug ? (
                          <Link className="ttd-archive__venue" href={`/venues/${e.venue.slug}`}>
                            {venue}
                          </Link>
                        ) : (
                          venue
                        )}
                      </span>
                    ) : null}
                    {e.isFree ? <span className="ttd-muted"> · Free</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Pager city={city.slug} topic={topic} page={page} pages={pages} full />
    </>
  );
}
