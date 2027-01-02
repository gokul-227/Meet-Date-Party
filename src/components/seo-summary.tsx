// Server-rendered summary of a public discovery page (event, venue, city, community, home). The discovery UI is a
// client app that fetches after hydration, so this gives crawlers and screen readers the page's main content and
// JSON-LD in the initial HTML. It is visually hidden: the client UI renders the same facts visibly.
import Link from "next/link";
import { reuseAllowed } from "@/lib/reuse";
import {
  breadcrumbJsonLd,
  cityJsonLd,
  communityJsonLd,
  eventDescription,
  eventJsonLd,
  eligibleEvent,
  isIndexableEvent,
  jsonLd,
  listingJsonLd,
  loadArtist,
  loadCity,
  loadOrganizer,
  profileJsonLd,
  loadCommunity,
  loadEvent,
  loadVenue,
  longDateTime,
  organizationJsonLd,
  venueDescription,
  venueJsonLd,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "@/lib/seo";
import { WEEKEND, thingsToDoHref, topicForCategory, whenPhrase } from "@/lib/things-to-do";
import { cityHubs, landingCounts } from "@/lib/things-to-do-server";
import { memberText } from "@/lib/official";
import { tidyName } from "@/lib/seo-descriptions";
import { archiveCities, archiveHref } from "@/lib/event-archive";

const LISTING_NAMES: Record<string, string> = {
  videos: "Event videos",
  events: "Events",
  venues: "Venues",
  nightlife: "Nightlife",
  communities: "Communities",
  cities: "Cities",
  discover: "Discover",
  organizers: "Organizers",
  artists: "Artists",
};
// SEO enrichment must never break the page: a failed query just omits the summary.
const safe = <T,>(p: Promise<T>) => p.catch(() => null);

/** "All events in <city>" for every city with an indexable event: page 1 of each archive links all its pages, so
 *  every event is at most 3 clicks from the page that renders this (home → archive → archive page → event). */
async function ArchiveLinks() {
  const cities = (await safe(archiveCities())) ?? [];
  return cities.length ? (
    <nav aria-label="All events by city">
      {cities.map((c) => (
        <Link key={c.slug} href={archiveHref(c.slug)}>
          All events in {c.name}{" "}
        </Link>
      ))}
    </nav>
  ) : null;
}

/** Cities with the most events this week (indexable "things to do" pages), for listing pages and the home page. */
async function topCities(limit = 24) {
  const counts = await safe(landingCounts());
  return counts ? [...counts.values()].filter((c) => c.week >= 3).sort((a, b) => b.week - a.week).slice(0, limit) : [];
}
const Ld = ({ data }: { data: unknown }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: jsonLd(data) }}
  />
);

export async function SeoSummary({ segments }: { segments: string[] }) {
  const [head, slug, extra] = segments;
  {
    if (!head) {
      const cities = await topCities(12);
      return (
        <>
          <Ld data={organizationJsonLd()} />
          <Ld data={{ "@context": "https://schema.org", ...breadcrumbJsonLd([]) }} />
          <div role="region" aria-label="Page summary" className="sr-only ttd-home-summary">
            {/* The visible page has the one <h1>. */}
            <h2>{SITE_NAME}</h2>
            <p>{SITE_DESCRIPTION}</p>
            <nav aria-label="Explore">
              <Link href="/events">Events</Link>{" "}
              <Link href="/venues">Venues</Link>{" "}
              <Link href="/nightlife">Nightlife</Link>{" "}
              <Link href="/communities">Communities</Link>{" "}
              <Link href="/cities">Cities</Link>{" "}
              <Link href="/things-to-do">Things to do</Link>{" "}
              <Link href="/ideas">Date and outing ideas</Link>
            </nav>
            {cities.length ? (
              <nav aria-label="City guides">
                {cities.map((c) => (
                  <Link key={c.slug} href={thingsToDoHref(c.slug)}>
                    Things to do in {c.name}{" "}
                  </Link>
                ))}
              </nav>
            ) : null}
            <ArchiveLinks />
          </div>
        </>
      );
    }
    if (!slug && LISTING_NAMES[head]) {
      // Listing pages are client-rendered lists; the server copy links the busiest city guides (crawl path to
      // every event: home → listing → city guide → event).
      const cities = await topCities();
      const items = cities.map((c) => ({ name: `Things to do in ${c.name}`, path: thingsToDoHref(c.slug) }));
      return (
        <>
          <Ld data={listingJsonLd(`/${head}`, LISTING_NAMES[head], items)} />
          <div role="region" aria-label="Page summary" className="sr-only">
            {items.length ? (
              <nav aria-label="City guides">
                {items.map((x) => (
                  <Link key={x.path} href={x.path}>
                    {x.name}{" "}
                  </Link>
                ))}
              </nav>
            ) : null}
            {head === "cities" || head === "events" ? <ArchiveLinks /> : null}
          </div>
        </>
      );
    }
    if ((head === "organizers" || head === "artists") && !extra) {
      const o = head === "organizers" ? await safe(loadOrganizer(slug)) : await safe(loadArtist(slug));
      if (!o) return null;
      return (
        <>
          <Ld data={profileJsonLd(head, o)} />
          <article role="region" aria-label="Page summary" className="sr-only">
            <h2>{tidyName(o.name)}</h2>
            {o.bio ? <p>{o.bio.slice(0, 2000)}</p> : null}
            {o.events.length ? (
              <ul>
                {o.events.map((e) => (
                  <li key={e.slug}>
                    <Link href={`/events/${e.slug}`}>{e.title}</Link> — {longDateTime(e.startsAt, e.timezone)}
                    {e.venueName ? ` at ${e.venueName}` : ""}, <Link href={`/cities/${e.city.slug}`}>{e.city.name}</Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        </>
      );
    }
    if (head === "nightlife" && slug === "clubs" && !extra)
      return <Ld data={listingJsonLd("/nightlife/clubs", "Nightclubs", [])} />;
    if (!slug || extra) return null;
    if (head === "events") {
      const e = await safe(loadEvent(slug));
      if (!e || !isIndexableEvent(e)) return null;
      const place = tidyName(e.venue?.name || e.venueName || "");
      const description = await eventDescription(e);
      // The visible page (client UI, server-rendered) has the one <h1>; this hidden copy uses <h2>.
      return (
        <>
          {/* Event rich results copy the listing into Google: only where the source licence allows it (lib/reuse.ts). */}
          {eligibleEvent(e) && reuseAllowed(e) && <Ld data={eventJsonLd(e, description)} />}
          <article role="region" aria-label="Page summary" className="sr-only">
            <h2>{e.title}</h2>
            <p>
              {e.status === "CANCELED" ? "Cancelled. " : ""}
              {longDateTime(e.startsAt, e.timezone)}
              {place ? ` at ${place}` : ""},{" "}
              <Link href={`/cities/${e.city.slug}`}>{e.city.name}</Link>,{" "}
              {e.city.country.name}
            </p>
            <p>{description.slice(0, 2000)}</p>
            {e.venue && !e.venue.adultOnly ? (
              <Link href={`/venues/${e.venue.slug}`}>{e.venue.name}</Link>
            ) : null}{" "}
            {topicForCategory(e.category) ? (
              <Link href={thingsToDoHref(e.city.slug, topicForCategory(e.category)!.slug)}>
                More {topicForCategory(e.category)!.label.toLowerCase()} in {e.city.name}
              </Link>
            ) : null}{" "}
            <Link href={thingsToDoHref(e.city.slug)}>Things to do in {e.city.name} this week</Link>{" "}
            <Link href={thingsToDoHref(e.city.slug, WEEKEND)}>{e.city.name} this weekend</Link>{" "}
            {e.organizer ? <Link href={`/organizers/${e.organizer.slug}`}>More events by {e.organizer.name}</Link> : null}{" "}
            {e.artists.map(({ artist }) => (
              <Link key={artist.slug} href={`/artists/${artist.slug}`}>
                {artist.name}{" "}
              </Link>
            ))}
          </article>
        </>
      );
    }
    if (head === "venues") {
      const v = await safe(loadVenue(slug));
      if (!v || v.adultOnly || v.status !== "ACTIVE") return null;
      return (
        <>
          <Ld data={venueJsonLd(v)} />
          <article role="region" aria-label="Page summary" className="sr-only">
            <h2>{tidyName(v.name)}</h2>
            <p>
              {v.address ? `${v.address}, ` : ""}
              <Link href={`/cities/${v.city.slug}`}>{v.city.name}</Link>,{" "}
              {v.city.country.name}
            </p>
            {v.openingHours ? <p>Opening hours: {v.openingHours}</p> : null}
            <p>{venueDescription(v).slice(0, 2000)}</p>
            {v.events.length ? (
              <>
                <h2>Upcoming events at {v.name}</h2>
                <ul>
                  {v.events.map((e) => (
                    <li key={e.slug}>
                      <Link href={`/events/${e.slug}`}>{e.title}</Link> —{" "}
                      {longDateTime(e.startsAt, e.timezone)}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <Link href={thingsToDoHref(v.city.slug)}>Things to do in {v.city.name} this week</Link>{" "}
            <Link href="/venues">More venues</Link>
          </article>
        </>
      );
    }
    if (head === "cities") {
      const c = await safe(loadCity(slug));
      if (!c) return null;
      const hubs = cityHubs((await safe(landingCounts()))?.get(c.slug)).slice(0, 16);
      return (
        <>
          <Ld data={cityJsonLd(c)} />
          <section aria-label="Page summary" className="sr-only">
            <h2>
              Things to do in {c.name}, {c.country.name}
            </h2>
            <p>
              {c._count.events} upcoming event{c._count.events === 1 ? "" : "s"} and {c._count.venues} venue{c._count.venues === 1 ? "" : "s"} in{" "}
              {c.name}.{" "}
              <Link href={thingsToDoHref(c.slug)}>Things to do in {c.name} this week</Link>{" "}
              <Link href={archiveHref(c.slug)}>All events in {c.name}</Link>
            </p>
            {hubs.length ? (
              <ul>
                {hubs.map((h) => (
                  <li key={h.topic.slug + h.when}>
                    <Link href={thingsToDoHref(c.slug, h.topic.slug, h.when)}>
                      {h.topic.label} in {c.name} {whenPhrase(h.when)}
                    </Link>{" "}
                    ({h.count})
                  </li>
                ))}
              </ul>
            ) : null}
            {c.events.length ? (
              <>
                <h2>Upcoming events in {c.name}</h2>
                <ul>
                  {c.events.map((e) => (
                    <li key={e.slug}>
                      <Link href={`/events/${e.slug}`}>{e.title}</Link> —{" "}
                      {longDateTime(e.startsAt, e.timezone)}
                      {e.venueName ? ` at ${e.venueName}` : ""}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {c.venues.length ? (
              <>
                <h2>Venues in {c.name}</h2>
                <ul>
                  {c.venues.map((v) => (
                    <li key={v.slug}>
                      <Link href={`/venues/${v.slug}`}>{v.name}</Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>
        </>
      );
    }
    if (head === "communities") {
      const m = await safe(loadCommunity(slug));
      if (!m || m.removed || m.visibility !== "PUBLIC") return null;
      return (
        <>
        <Ld data={communityJsonLd(m)} />
        <article role="region" aria-label="Page summary" className="sr-only">
          {/* The visible community page has the one <h1> (LIVE-006). */}
          <h2>{m.name}</h2>
          <p>
            {memberText(m.memberCount)}
            {m.city ? (
              <>
                {" "}
                · <Link href={`/cities/${m.city.slug}`}>{m.city.name}</Link>
              </>
            ) : null}
          </p>
          {m.description ? <p>{m.description.slice(0, 2000)}</p> : null}
        </article>
        </>
      );
    }
  }
  return null;
}
