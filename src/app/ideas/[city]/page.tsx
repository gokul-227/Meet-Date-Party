// /ideas/<city>: date and outing ideas matched to the city's real events and places. The page is usable signed out;
// filtering runs in the browser. Cities without enough data render what they have but stay out of the index.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { FriendsOutArt, SkylineArt } from "@/components/artwork/scenes";
import { IdeasBoard } from "@/components/ideas/ideas-board";
import { JoinBand } from "@/components/public/kit";
import { absUrl, breadcrumbJsonLd, clip, fitTitle, jsonLd, NOINDEX_FOLLOW, pageMeta, siteUrl } from "@/lib/seo";
import { IDEA_DAYS, ideasHref, shownListings } from "@/lib/ideas";
import { ideaCityMap, loadCityIdeas, nearbyIdeaCities } from "@/lib/ideas-server";
import { thingsToDoHref } from "@/lib/things-to-do";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string }> };

async function resolve(params: Props["params"]) {
  const input = (await params).city;
  const data = await loadCityIdeas(input);
  if (!data) notFound();
  if (data.city.slug !== input) permanentRedirect(ideasHref(data.city.slug));
  const ready = !!(await ideaCityMap().catch(() => null))?.get(data.city.slug)?.ready;
  return { ...data, ready };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, ideas, ready } = await resolve(params);
  const first = ideas.flatMap((i) => shownListings(i)).find((l) => l.type === "event");
  const meta = pageMeta(
    fitTitle(`Date ideas in ${city.name}: first dates and group outings`, `Date and outing ideas in ${city.name}`, `Date ideas in ${city.name}`),
    clip(
      `${ideas.length} date and outing ideas in ${city.name}, ${city.country.name}, matched to real events and places${first ? `, such as ${first.title}` : ""}. Filter by budget, weather or day.`,
      154,
    ),
    ideasHref(city.slug),
    undefined,
    "website",
    `/og/ideas/${city.slug}`,
  );
  return ready ? meta : { ...meta, ...NOINDEX_FOLLOW };
}

export default async function CityIdeas({ params }: Props) {
  const { city, ideas } = await resolve(params);
  const nearby = await nearbyIdeaCities(city).catch(() => []);
  const path = ideasHref(city.slug);
  const url = absUrl(path);
  const heading = `Date and outing ideas in ${city.name}`;
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage", "@id": url + "#webpage", url, name: heading, inLanguage: "en",
        isPartOf: { "@id": siteUrl() + "/#website" }, breadcrumb: { "@id": url + "#breadcrumb" }, mainEntity: { "@id": url + "#list" },
      },
      {
        "@type": "ItemList", "@id": url + "#list", numberOfItems: ideas.length,
        itemListElement: ideas.map((i, n) => ({ "@type": "ListItem", position: n + 1, name: i.title, url: `${url}#idea-${i.id}` })),
      },
      { ...breadcrumbJsonLd([["Ideas", "/ideas"], [city.name, path]]), "@id": url + "#breadcrumb" },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className="ideas-crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <Link href="/ideas">Ideas</Link>
          </li>
          <li>
            <span aria-current="page">{city.name}</span>
          </li>
        </ol>
      </nav>
      <header className="ideas-head">
        <div className="ideas-head__copy">
          <h1>{heading}</h1>
          <p>
            {ideas.length
              ? `Every idea links to a real event in the next ${IDEA_DAYS} days or a place in ${city.name}. Filter for your plans, or let us pick one.`
              : `There are no events or places to build ideas from in ${city.name} yet.`}
          </p>
        </div>
        <span className="pk-sky ideas-head__art">
          <SkylineArt seed={city.slug} tone={2} />
        </span>
      </header>

      {ideas.length ? (
        <IdeasBoard ideas={ideas} city={{ slug: city.slug, name: city.name }} />
      ) : (
        <p className="pk-card">
          <Link className="pk-link" href="/ideas">
            Choose another city
          </Link>
        </p>
      )}

      <section className="pk-card ideas-safe" aria-labelledby="ideas-safe">
        <h2 id="ideas-safe">Meeting someone for the first time?</h2>
        <p>
          Choose a public place, tell a friend where you are going and sort out your own way home. Times and prices come from the
          organizers, so check the listing before you go. <Link className="pk-link" href="/safety">Read our safety tips</Link>
        </p>
      </section>

      <div className="pk-cols pk-cols--2">
        <section className="pk-card" aria-labelledby="ideas-more">
          <h2 id="ideas-more" className="pk-card__title">More in {city.name}</h2>
          <nav className="pk-chips pk-chips--brand" aria-labelledby="ideas-more">
            <Link href={thingsToDoHref(city.slug)}>Things to do this week</Link>
            <Link href={`/cities/${city.slug}`}>Events and venues guide</Link>
            <Link href={`/communities?city=${city.slug}`}>Communities</Link>
          </nav>
        </section>
        {nearby.length ? (
          <section className="pk-card" aria-labelledby="ideas-near">
            <h2 id="ideas-near" className="pk-card__title">Ideas in other cities</h2>
            <nav className="pk-chips" aria-labelledby="ideas-near">
              {nearby.map((c) => (
                <Link key={c.slug} href={ideasHref(c.slug)}>
                  {c.name}
                </Link>
              ))}
            </nav>
          </section>
        ) : null}
      </div>

      <JoinBand title={`Find people to go out with in ${city.name}`} next={path} art={<FriendsOutArt />}>
        Plan an idea with friends, see who else wants to go and save events for later. Free during launch.
      </JoinBand>
    </>
  );
}
