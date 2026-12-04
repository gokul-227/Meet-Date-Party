// /things-to-do: hub listing every city with an indexable "things to do" page and its top topics.
import Link from "next/link";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { absUrl, breadcrumbJsonLd, jsonLd, SITE_NAME } from "@/lib/seo";
import { MIN_ITEMS, TOPICS, thingsToDoHref } from "@/lib/things-to-do";
import { landingCounts } from "@/lib/things-to-do-server";

export const dynamic = "force-dynamic";

const title = "Things to do this week in cities around the world";
const description = "Concerts, nightlife, comedy, festivals, exhibitions and more: upcoming events this week, city by city.";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/things-to-do" },
  openGraph: { title, description, url: "/things-to-do", type: "website", siteName: SITE_NAME, images: [{ url: "/og/landing", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og/landing"] },
};

export default async function Page() {
  const counts = await landingCounts().catch(() => new Map());
  const cities = [...counts.values()].filter((c) => c.week >= MIN_ITEMS).sort((a, b) => b.week - a.week);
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="ttd-head">
        <h1>Things to do this week</h1>
        <p className="ttd-intro">
          {cities.length} cities with at least {MIN_ITEMS} upcoming events in the next 7 days. Pick a city for today, the weekend and the week ahead.
        </p>
      </header>
      <ul className="ttd-cities">
        {cities.map((c) => (
          <li key={c.slug}>
            <Card pad>
              <h2>
                <Link href={thingsToDoHref(c.slug)}>Things to do in {c.name}</Link>
              </h2>
              <p className="ttd-muted">
                {c.week} events this week · {c.countryCode}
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
    </>
  );
}
