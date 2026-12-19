// /things-to-do: hub listing every city with an indexable "things to do" page and its top topics.
import Link from "./guide-link";
import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { JoinCard } from "@/components/auth-gate";
import { absUrl, breadcrumbJsonLd, clip, jsonLd, pageMeta, NOINDEX_FOLLOW } from "@/lib/seo";
import { MIN_ITEMS, TOPICS, thingsToDoHref } from "@/lib/things-to-do";
import { landingCounts } from "@/lib/things-to-do-server";
import { archiveCities, archiveHref } from "@/lib/event-archive";

export const dynamic = "force-dynamic";

const title = "Things to do this week, city by city";
const description =
  "Concerts, nightlife, comedy, festivals, exhibitions and more: upcoming events this week, city by city.";
export async function generateMetadata(): Promise<Metadata> {
  const cities = [...((await landingCounts().catch(() => null))?.values() ?? [])]
    .filter(c => c.week >= MIN_ITEMS).sort((a, b) => b.week - a.week);
  const summary = cities.length
    ? clip(`This week by city · ${cities.slice(0, 5).map(c => `${c.name} (${c.week})`).join(", ")}. Explore events by date and category.`, 154)
    : description;
  const meta = pageMeta(title, summary, "/things-to-do", undefined, "website", "/og/landing");
  return cities.length ? meta : { ...meta, ...NOINDEX_FOLLOW };
}

export default async function Page() {
  const counts = await landingCounts().catch(() => null);
  const cities = [...(counts?.values() ?? [])]
    .filter((c) => c.week >= MIN_ITEMS)
    .sort((a, b) => b.week - a.week);
  // Every city with an indexable event, including quiet ones without a weekly guide (crawl path to all events).
  const archives = await archiveCities().catch(() => null);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ItemList",
        numberOfItems: cities.length,
        itemListElement: cities.slice(0, 100).map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absUrl(thingsToDoHref(c.slug)),
          name: `Things to do in ${c.name}`,
        })),
      },
      breadcrumbJsonLd([["Things to do", "/things-to-do"]]),
    ],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(ld) }}
      />
      <header className="ttd-head">
        <h1>Things to do this week</h1>
        <p className="ttd-intro">
          Pick a city to see events today, this weekend or later in the week.
          {cities.length
            ? ` Each guide has at least ${MIN_ITEMS} events in the next 7 days.`
            : null}
        </p>
        <Link className="ttd-primary" href="/cities">
          Find a city
        </Link>
      </header>
      <JoinCard />
      {!counts || !archives ? (
        <Card pad role="alert">
          Some city guides could not load.{" "}
          <Link href="/events">Browse events</Link>
        </Card>
      ) : !cities.length ? (
        <Card pad role="status">
          No weekly guides yet. <Link href="/events">See upcoming events</Link>
        </Card>
      ) : null}
      <ul className="ttd-cities">
        {cities.map((c) => (
          <li key={c.slug}>
            <Card pad>
              <h2>
                <MapPin size={20} aria-hidden="true" />
                <Link href={thingsToDoHref(c.slug)}>
                  Things to do in {c.name}
                </Link>
              </h2>
              <p className="ttd-muted">
                {c.week} events this week · {c.countryCode} ·{" "}
                <Link href={archiveHref(c.slug)}>All upcoming events</Link>
              </p>
              <p className="ttd-topiclinks">
                {TOPICS.filter((t) => (c.topics[t.slug] ?? 0) >= MIN_ITEMS)
                  .slice(0, 5)
                  .map((t) => (
                    <Link key={t.slug} href={thingsToDoHref(c.slug, t.slug)}>
                      {t.label}
                    </Link>
                  ))}
              </p>
            </Card>
          </li>
        ))}
      </ul>
      {archives?.length ? (
        <section className="ttd-directory" aria-labelledby="ttd-all-h">
          <h2 id="ttd-all-h">All events, city by city</h2>
          <p className="ttd-topiclinks">
            {archives.map((c) => (
              <Link key={c.slug} href={archiveHref(c.slug)}>
                {c.name} · {c.count}
              </Link>
            ))}
          </p>
        </section>
      ) : null}
    </>
  );
}
