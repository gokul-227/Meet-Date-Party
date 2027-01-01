"use client";
// /nightlife: dark city guide (RA-inspired layout, original design). /nightlife/clubs reuses the venue search,
// /nightlife/clubs/:slug reuses the venue page with nightlife styling.
import { WebPostsBlock } from "@/components/web-posts/web-posts";
import { AuthGate } from "@/components/auth-gate";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MUSIC_GENRES, NIGHTLIFE_VENUE_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { RemoteImg } from "@/components/remote-img";
import { venueCover } from "@/lib/media/covers";
import { CityPrompt } from "./city-prompt";
import { useCity } from "./shell-widgets";
import { AdultToggle, Empty, ErrorBox, EventCard, Loading, OpenBadge, genreLabel, useAdultPref, useApi, venueCategoryLabel, type EventCardT } from "./ev-common";
import { DayGroupedList } from "./ev-list";
import { VenueDetail, VenueSearch } from "./venues";

import { NIGHTLIFE_EVERYWHERE } from "@/lib/discovery/events-query";
import { isOpenAt } from "@/lib/discovery/venues-hours";

type Guide = {
  city: { slug: string; name: string; timezone: string } | null;
  events: EventCardT[];
  popular: EventCardT[];
  clubs: { slug: string; name: string; category: string; address: string; imageUrl: string; ratingAvg: number; ratingCount: number; openingHours: string; upcomingEvents: number }[];
  artists: { slug: string; name: string; genres: string[]; gigs: number }[];
  promoters: { slug: string; name: string; verified: boolean; events: number }[];
};
const TABS: [string, string][] = [
  ["tonight", "Tonight"],
  ["weekend", "This weekend"],
  ["upcoming", "Upcoming"],
];

export function NightlifeModule(props: ModuleProps) {
  const [, a, b] = props.segments;
  if (a === "clubs" && b)
    return (
      <div className="nl-theme nl-wrap">
        <VenueDetail {...props} slug={b} night />
      </div>
    );
  if (a === "clubs")
    return (
      <div className="nl-theme nl-wrap">
        <VenueSearch {...props} presetCategories={[...NIGHTLIFE_VENUE_CATEGORIES]} title="Clubs & bars" />
      </div>
    );
  return <NightlifeGuide {...props} />;
}

function NightlifeGuide({ me }: ModuleProps) {
  const city = useCity();
  const [adult, setAdult] = useAdultPref(!!me);
  const [tab, setTab] = useState("tonight"),
    [genre, setGenre] = useState("");
  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get("genre");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
    if (g && MUSIC_GENRES.includes(g)) setGenre(g);
  }, []);
  const { data, error, loading, reload } = useApi<Guide>(city ? `events/nightlife-guide?city=${city.slug}&preset=${tab}${genre ? `&genre=${genre}` : ""}${adult ? "&adult=1" : ""}` : null);
  const everywhere = useApi<{ items: EventCardT[] }>(city ? null : NIGHTLIFE_EVERYWHERE);
  return (
    <div className="nl-theme nl-wrap">
      <header className="nl-head nl-banner">
        <div>
          <p className="nl-kicker">Nightlife guide</p>
          <h1>{city ? `Nightlife in ${city.name}` : "Find your night out"}</h1>
          <p className="nl-sub">Club nights, live music and line-ups from organizers and open city listings.</p>
        </div>
      </header>
      <div className="ev-bar nl-bar">
        <div className="ev-tabs" role="tablist" aria-label="When">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="ev-pills">
          <Link className="ev-pill" href="/nightlife/clubs">
            All clubs
          </Link>
          <AdultToggle signedIn={!!me} on={adult} set={setAdult} />
        </div>
      </div>
      <div className="mdp-chips nl-genres" role="group" aria-label="Genres">
        <button className="mdp-chip" aria-pressed={!genre} onClick={() => setGenre("")}>
          All genres
        </button>
        {MUSIC_GENRES.map((g) => (
          <button key={g} className="mdp-chip" aria-pressed={genre === g} onClick={() => setGenre(genre === g ? "" : g)}>
            {genreLabel(g)}
          </button>
        ))}
      </div>
      {!city ? (
        <>
          <CityPrompt path="/nightlife">See club nights, line-ups, bars and who is playing near you.</CityPrompt>
          {!!everywhere.data?.items.length && (
            <section aria-labelledby="nl-all-h">
              <h2 id="nl-all-h" className="nl-h">
                Club nights coming up in every city
              </h2>
              <DayGroupedList items={everywhere.data.items} signedIn={!!me} adult={adult} />
            </section>
          )}
        </>
      ) : error ? (
        <ErrorBox error={error} retry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading nightlife guide" />
      ) : data ? (
        <div className="nl-grid">
          <div className="nl-main">
            {data.popular.length > 0 && (
              <section aria-labelledby="pop-h">
                <h2 id="pop-h" className="nl-h">
                  Popular
                </h2>
                <div className="ev-railtrack">
                  {data.popular.map((e) => (
                    <EventCard key={e.id} e={e} adult={adult} />
                  ))}
                </div>
              </section>
            )}
            <section aria-labelledby="ev-h">
              <h2 id="ev-h" className="nl-h">
                {TABS.find(([k]) => k === tab)?.[1]}
                {genre ? ` · ${genreLabel(genre)}` : ""} <small>({data.events.length})</small>
              </h2>
              {data.events.length ? (
                <DayGroupedList items={data.events} signedIn={!!me} adult={adult} />
              ) : (
                <Empty art="night" title="Nothing listed for this selection">
                  <p>
                    Promoters can <AuthGate action="create" title="Sign up to submit a night" payload={{ kind: "nav", href: "/events/new" }}><Link href="/events/new">submit a night</Link></AuthGate>; imports from open sources appear automatically.
                  </p>
                </Empty>
              )}
            </section>
          </div>
          <aside className="nl-side">
            <section aria-labelledby="clubs-h">
              <h2 id="clubs-h" className="nl-h">
                Clubs & bars
              </h2>
              {data.clubs.length ? (
                <ul className="nl-list">
                  {data.clubs.map((c) => (
                    <li key={c.slug}>
                      <span className="nl-dot" aria-hidden>
                        <RemoteImg src={venueCover(c).src} width={48} height={48} sizes="48px" />
                      </span>
                      <div>
                        <Link href={`/nightlife/clubs/${c.slug}`}>{c.name}</Link>
                        <small>
                          {venueCategoryLabel(c.category)} · {c.upcomingEvents} upcoming
                        </small>
                      </div>
                      <OpenBadge open={isOpenAt(c.openingHours, new Date(), data.city!.timezone)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="nl-sub">No clubs listed in this city yet.</p>
              )}
            </section>
            <section aria-labelledby="art-h">
              <h2 id="art-h" className="nl-h">
                Artists playing
              </h2>
              {data.artists.length ? (
                <ul className="nl-list">
                  {data.artists.map((a) => (
                    <li key={a.slug}>
                      <div>
                        <Link href={`/artists/${a.slug}`}>{a.name}</Link>
                        <small>
                          {a.gigs} {a.gigs === 1 ? "date" : "dates"}
                        </small>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="nl-sub">Line-ups appear when events list artists.</p>
              )}
            </section>
            <section aria-labelledby="pro-h">
              <h2 id="pro-h" className="nl-h">
                Promoters
              </h2>
              {data.promoters.length ? (
                <ul className="nl-list">
                  {data.promoters.map((p) => (
                    <li key={p.slug}>
                      <div>
                        <Link href={`/organizers/${p.slug}`}>{p.name}</Link>
                        <small>{p.events} events</small>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="nl-sub">No promoters in this selection.</p>
              )}
            </section>
          </aside>
        </div>
      ) : null}
      <WebPostsBlock signedIn={!!me} topic="nightlife" limit={4} />
    </div>
  );
}
