// Server-rendered summary of a public discovery page (event, venue, city, community, home). The discovery UI is a
// client app that fetches after hydration, so this gives crawlers and screen readers the page's main content and
// JSON-LD in the initial HTML. It is visually hidden: the client UI renders the same facts visibly.
import Link from "next/link";
import {
  breadcrumbJsonLd,
  cityJsonLd,
  eventDescription,
  eventJsonLd,
  isIndexableEvent,
  jsonLd,
  loadCity,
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
import { thingsToDoHref, topicForCategory } from "@/lib/things-to-do";
import { tidyName } from "@/lib/seo-descriptions";

const LISTING_NAMES: Record<string, string> = {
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
      return (
        <>
          <Ld data={organizationJsonLd()} />
          <div className="sr-only">
            <h1>{SITE_NAME}</h1>
            <p>{SITE_DESCRIPTION}</p>
            <nav aria-label="Explore">
              <Link href="/events">Events</Link>{" "}
              <Link href="/venues">Venues</Link>{" "}
              <Link href="/nightlife">Nightlife</Link>{" "}
              <Link href="/communities">Communities</Link>{" "}
              <Link href="/cities">Cities</Link>
            </nav>
          </div>
        </>
      );
    }
    if (!slug && LISTING_NAMES[head]) return <Ld data={{ "@context": "https://schema.org", ...breadcrumbJsonLd([[LISTING_NAMES[head], `/${head}`]]) }} />;
    if (!slug || extra) return null;
    if (head === "events") {
      const e = await safe(loadEvent(slug));
      if (!e || !isIndexableEvent(e)) return null;
      const place = tidyName(e.venue?.name || e.venueName || "");
      const description = await eventDescription(e);
      // The visible page (client UI, server-rendered) has the one <h1>; this hidden copy uses <h2>.
      return (
        <>
          <Ld data={eventJsonLd(e, description)} />
          <article className="sr-only">
            <h2>{e.title}</h2>
            <p>
              {e.status === "CANCELED" ? "Cancelled. " : ""}
              {longDateTime(e.startsAt, e.timezone)}
              {place ? ` at ${place}` : ""},{" "}
              <Link href={`/cities/${e.city.slug}`}>{e.city.name}</Link>,{" "}
              {e.city.country.name}
            </p>
            {e.address ? <p>{e.address}</p> : null}
            <p>{description.slice(0, 2000)}</p>
            {e.venue && !e.venue.adultOnly ? (
              <Link href={`/venues/${e.venue.slug}`}>{e.venue.name}</Link>
            ) : null}{" "}
            {topicForCategory(e.category) ? (
              <Link href={thingsToDoHref(e.city.slug, topicForCategory(e.category)!.slug)}>
                More {topicForCategory(e.category)!.label.toLowerCase()} in {e.city.name}
              </Link>
            ) : null}{" "}
            <Link href={thingsToDoHref(e.city.slug)}>Things to do in {e.city.name} this week</Link>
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
          <article className="sr-only">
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
          </article>
        </>
      );
    }
    if (head === "cities") {
      const c = await safe(loadCity(slug));
      if (!c) return null;
      return (
        <>
          <Ld data={cityJsonLd(c)} />
          <section className="sr-only">
            <h2>
              Things to do in {c.name}, {c.country.name}
            </h2>
            <p>
              {c._count.events} upcoming events and {c._count.venues} venues in{" "}
              {c.name}.{" "}
              <Link href={thingsToDoHref(c.slug)}>Things to do in {c.name} this week</Link>
            </p>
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
        <Ld data={{ "@context": "https://schema.org", ...breadcrumbJsonLd([["Communities", "/communities"], [m.name, `/communities/${m.slug}`]]) }} />
        <article className="sr-only">
          {/* The visible community page has the one <h1> (LIVE-006). */}
          <h2>{m.name}</h2>
          <p>
            {m.memberCount} members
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
