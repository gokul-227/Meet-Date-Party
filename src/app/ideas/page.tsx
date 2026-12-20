// /ideas: hub of the free "date and outing ideas" tool. Lists the cities with enough real listings and the evergreen
// catalogue. Thresholds and matching: src/lib/ideas.ts.
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Filter, MapPin, UsersRound } from "lucide-react";
import { CityGuideArt, FriendsOutArt, SkylineArt, TopicArt } from "@/components/artwork/scenes";
import { JoinBand } from "@/components/public/kit";
import { absUrl, breadcrumbJsonLd, jsonLd, NOINDEX_FOLLOW, pageMeta, siteUrl } from "@/lib/seo";
import { IDEAS, MIN_IDEA_EVENTS, MOODS, IDEA_DAYS, ideasHref } from "@/lib/ideas";
import { readyIdeaCities } from "@/lib/ideas-server";

export const dynamic = "force-dynamic";

const title = "Date and outing ideas near you";
const description =
  "Free date and group outing ideas, matched to real events and places in your city. Filter by first date, cheap, rainy day or after work. No account needed.";

export async function generateMetadata(): Promise<Metadata> {
  const cities = await readyIdeaCities().catch(() => []);
  const meta = pageMeta(title, description, "/ideas", undefined, "website", "/og/ideas");
  return cities.length ? meta : { ...meta, ...NOINDEX_FOLLOW };
}

const STEPS = [
  [MapPin, "pk-ico", "Pick a city", `Every city here has at least ${MIN_IDEA_EVENTS} events in the next ${IDEA_DAYS} days.`],
  [Filter, "pk-ico pk-ico--violet", "Say what you need", "First date, low budget, bad weather, a big group or straight after work."],
  [CalendarCheck, "pk-ico pk-ico--green", "Open a real listing", "Each idea links to an event or a place you can go to."],
  [UsersRound, "pk-ico pk-ico--pink", "Plan it together", "Start an outing from the idea and send friends the link."],
] as const;

export default async function IdeasHub() {
  const cities = await readyIdeaCities().catch(() => null);
  const url = absUrl("/ideas");
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", "@id": url + "#webpage", url, name: title, description, inLanguage: "en", isPartOf: { "@id": siteUrl() + "/#website" }, mainEntity: { "@id": url + "#list" } },
      {
        "@type": "ItemList",
        "@id": url + "#list",
        numberOfItems: Math.min(cities?.length ?? 0, 100),
        itemListElement: (cities ?? []).slice(0, 100).map((c, i) => ({ "@type": "ListItem", position: i + 1, name: `Date and outing ideas in ${c.name}`, url: absUrl(ideasHref(c.slug)) })),
      },
      breadcrumbJsonLd([["Ideas", "/ideas"]]),
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <section className="pk-hero ideas-hero" aria-labelledby="ideas-h">
        <div className="pk-hero__copy">
          <h1 id="ideas-h">Date and outing ideas in your city</h1>
          <p className="pk-hero__lede">Not sure what to do together? Pick a city and get ideas that match real events and places. Free, and no account needed.</p>
          {cities?.length ? (
            <div className="pk-actions">
              <a className="pk-btn pk-btn--white" href="#cities">
                Choose a city
              </a>
            </div>
          ) : null}
        </div>
        <div className="pk-hero__art">
          <CityGuideArt />
        </div>
      </section>

      <section className="pk-section" id="cities" aria-labelledby="ideas-cities">
        <div className="pk-section__head">
          <h2 id="ideas-cities">Choose a city</h2>
          <Link href="/cities">All cities</Link>
        </div>
        {!cities ? (
          <p className="pk-card" role="alert">
            The city list could not load. Please try again in a moment.
          </p>
        ) : !cities.length ? (
          <p className="pk-card">
            No city has enough listings for ideas right now. <Link className="pk-link" href="/events">Browse all events</Link>
          </p>
        ) : (
          <ul className="ideas-cities">
            {cities.slice(0, 24).map((c, i) => (
              <li key={c.slug}>
                <Link className="ideas-city" href={ideasHref(c.slug)}>
                  <span className="pk-sky">
                    <SkylineArt seed={c.slug} tone={i} />
                  </span>
                  <span className="ideas-city__body">
                    <strong>{c.name}</strong>
                    <span>
                      {c.ideas}+ ideas · {c.events} upcoming events
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {cities && cities.length > 24 ? (
          <nav className="pk-chips pk-chips--brand" aria-label="More cities with ideas">
            {cities.slice(24).map((c) => (
              <Link key={c.slug} href={ideasHref(c.slug)}>
                {c.name}
              </Link>
            ))}
          </nav>
        ) : null}
      </section>

      <section className="pk-section" aria-labelledby="ideas-how">
        <div className="pk-section__head">
          <h2 id="ideas-how">How it works</h2>
        </div>
        <ol className="pk-cols pk-cols--4">
          {STEPS.map(([Icon, cls, h, p]) => (
            <li key={h} className="pk-card">
              <span className={cls} aria-hidden="true">
                <Icon size={24} />
              </span>
              <h3>{h}</h3>
              <p>{p}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="pk-section" aria-labelledby="ideas-all">
        <div className="pk-section__head">
          <h2 id="ideas-all">Ideas that work in any city</h2>
        </div>
        <ul className="ideas-evergreen">
          {IDEAS.map((i) => (
            <li key={i.id} className="pk-card ideas-ever">
              <span className="ideas-ever__art" aria-hidden="true">
                <TopicArt topic={i.art} />
              </span>
              <h3>
                <Link href={i.browse}>{i.title}</Link>
              </h3>
              <p>{i.blurb}</p>
              {i.moods.length ? (
                <p className="ideas-tags">
                  {i.moods.map((m) => (
                    <span key={m}>{MOODS.find((x) => x.slug === m)!.label}</span>
                  ))}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <JoinBand title="Found something? Bring people." next="/go-together" art={<FriendsOutArt />}>
        Start an outing, send the link to friends, or let others who want to go ask to join. Free during launch.
      </JoinBand>
    </>
  );
}
