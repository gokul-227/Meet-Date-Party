"use client";
// /nightlife: dark city guide (RA-inspired layout, original design). /nightlife/clubs reuses the venue search,
// /nightlife/clubs/:slug reuses the venue page with nightlife styling.
import { WebPostsBlock } from "@/components/web-posts/web-posts";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "@/app/place-journey.css";
import { Megaphone, Mic2 } from "lucide-react";
import { AuthGate } from "@/components/auth-gate";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  MUSIC_GENRES,
  NIGHTLIFE_VENUE_CATEGORIES,
} from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { RemoteImg } from "@/components/remote-img";
import { eventCover, venueCover, wideCover } from "@/lib/media/covers";
import { CityPrompt } from "./city-prompt";
import { useCity } from "./shell-widgets";
import {
  AdultToggle,
  ErrorBox,
  Loading,
  genreLabel,
  useAdultPref,
  useApi,
  venueCategoryLabel,
  whenText,
  type EventCardT,
} from "./ev-common";
import { DayGroupedList } from "./ev-list";
import { VenueDetail, VenueSearch } from "./venues";

import { NIGHTLIFE_EVERYWHERE } from "@/lib/discovery/events-query";
import { isOpenAt } from "@/lib/discovery/venues-hours";

type Guide = {
  city: { slug: string; name: string; timezone: string } | null;
  events: EventCardT[];
  popular: EventCardT[];
  clubs: {
    slug: string;
    name: string;
    category: string;
    address: string;
    imageUrl: string;
    ratingAvg: number;
    ratingCount: number;
    openingHours: string;
    upcomingEvents: number;
  }[];
  artists: { slug: string; name: string; genres: string[]; gigs: number }[];
  promoters: {
    slug: string;
    name: string;
    verified: boolean;
    events: number;
  }[];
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
        <VenueSearch
          {...props}
          presetCategories={[...NIGHTLIFE_VENUE_CATEGORIES]}
          title="Clubs and bars"
        />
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
  const { data, error, loading, reload } = useApi<Guide>(
    city
      ? `events/nightlife-guide?city=${city.slug}&preset=${tab}${genre ? `&genre=${genre}` : ""}${adult ? "&adult=1" : ""}`
      : null,
  );
  const everywhere = useApi<{ items: EventCardT[] }>(
    city ? null : NIGHTLIFE_EVERYWHERE,
  );
  const lead = data?.events[0];
  const rest = data?.events.slice(1) ?? [];
  // Popular nights already on the page are not repeated.
  const popular = (data?.popular ?? []).filter(
    (e) => !data?.events.some((x) => x.id === e.id),
  );
  return (
    <div className="nl-theme nl-wrap plc">
      <header className="evj-head">
        <h1>{city ? `Nightlife in ${city.name}` : "Find your night out"}</h1>
      </header>
      <div className="evj-find">
        <div className="evj-row" role="group" aria-label="When">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
          <i aria-hidden />
          <AdultToggle signedIn={!!me} on={adult} set={setAdult} />
        </div>
        <div className="evj-row" role="group" aria-label="Genres">
          <button
            type="button"
            aria-pressed={!genre}
            onClick={() => setGenre("")}
          >
            All music
          </button>
          {MUSIC_GENRES.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={genre === g}
              onClick={() => setGenre(genre === g ? "" : g)}
            >
              {genreLabel(g).replace(/^./, (x) => x.toUpperCase())}
            </button>
          ))}
        </div>
      </div>
      {!city ? (
        <>
          <CityPrompt path="/nightlife">
            See club nights, line-ups, bars and who is playing near you.
          </CityPrompt>
          {!!everywhere.data?.items.length && (
            <section aria-labelledby="nl-all-h">
              <h2 id="nl-all-h" className="nl-h">
                Club nights coming up in every city
              </h2>
              <DayGroupedList
                items={everywhere.data.items}
                signedIn={!!me}
                adult={adult}
              />
            </section>
          )}
        </>
      ) : error ? (
        <ErrorBox error={error} retry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading nightlife guide" />
      ) : data ? (
        <>
          {lead ? (
            <Link className="evj-lead" href={`/events/${lead.slug}`}>
              <RemoteImg
                src={wideCover(eventCover(lead).src)}
                fill
                sizes="(max-width: 1180px) 100vw, 1180px"
                preload
              />
              <em>{TABS.find(([k]) => k === tab)?.[1]}</em>
              <time dateTime={lead.startsAt} suppressHydrationWarning>
                {whenText(lead.startsAt, lead.timezone)}
              </time>
              <strong>{lead.title}</strong>
              <span>{lead.venueName}</span>
              <b>See the night</b>
            </Link>
          ) : (
            <section className="goj-first">
              <h2>
                {tab === "tonight" ? "Quiet tonight" : "Nothing listed yet"}
              </h2>
              <p>
                {genre
                  ? "Try all music, or another day."
                  : "See what is coming up, or put your own night on."}
              </p>
              {genre ? (
                <button
                  type="button"
                  className="mdp-btn mdp-primary"
                  onClick={() => setGenre("")}
                >
                  All music
                </button>
              ) : tab !== "upcoming" ? (
                <button
                  type="button"
                  className="mdp-btn mdp-primary"
                  onClick={() => setTab("upcoming")}
                >
                  See what is coming up
                </button>
              ) : (
                <AuthGate
                  action="create"
                  title="Sign up to submit a night"
                  payload={{ kind: "nav", href: "/events/new" }}
                >
                  <Link className="mdp-btn mdp-primary" href="/events/new">
                    Submit a night
                  </Link>
                </AuthGate>
              )}
            </section>
          )}
          {rest.length > 0 && (
            <DayGroupedList items={rest} signedIn={!!me} adult={adult} />
          )}
          {popular.length > 0 && (
            <section className="hm-row" aria-labelledby="pop-h">
              <div className="hm-row__head">
                <h2 id="pop-h">Popular</h2>
              </div>
              <ul className="hm-rail">
                {popular.map((e) => (
                  <li key={e.id}>
                    <Link className="goj-plan" href={`/events/${e.slug}`}>
                      <RemoteImg src={eventCover(e).src} fill sizes="270px" />
                      <time dateTime={e.startsAt} suppressHydrationWarning>
                        {whenText(e.startsAt, e.timezone)}
                      </time>
                      <strong>{e.title}</strong>
                      <span>{e.venueName}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="hm-row" aria-labelledby="clubs-h">
            <div className="hm-row__head">
              <h2 id="clubs-h">Clubs and bars</h2>
              <Link href="/nightlife/clubs">See all</Link>
            </div>
            {data.clubs.length ? (
              <ul className="hm-rail">
                {data.clubs.map((c) => {
                  const open = isOpenAt(
                    c.openingHours,
                    new Date(),
                    data.city!.timezone,
                  );
                  return (
                    <li key={c.slug}>
                      <Link
                        className="goj-plan vn-card"
                        href={`/nightlife/clubs/${c.slug}`}
                      >
                        <RemoteImg src={venueCover(c).src} fill sizes="270px" />
                        {open !== null && (
                          <em className={open ? "vn-is-open" : undefined}>
                            {open ? "Open now" : "Closed now"}
                          </em>
                        )}
                        <strong>{c.name}</strong>
                        <span>
                          {venueCategoryLabel(c.category)}
                          {c.upcomingEvents > 0 &&
                            `, ${c.upcomingEvents} coming up`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="pro-none">
                None listed yet. <Link href="/venues/new">Add one</Link>
              </p>
            )}
          </section>
          {data.artists.length > 0 && (
            <section className="hm-row" aria-labelledby="art-h">
              <div className="hm-row__head">
                <h2 id="art-h">Who’s playing</h2>
              </div>
              <ul className="nl-names">
                {data.artists.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/artists/${a.slug}`}>
                      <Mic2 size={22} aria-hidden />
                      <strong>{a.name}</strong>
                      <small>
                        {a.gigs} {a.gigs === 1 ? "date" : "dates"}
                      </small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.promoters.length > 0 && (
            <section className="hm-row" aria-labelledby="pro-h">
              <div className="hm-row__head">
                <h2 id="pro-h">Who puts it on</h2>
              </div>
              <ul className="nl-names">
                {data.promoters.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/organizers/${p.slug}`}>
                      <Megaphone size={22} aria-hidden />
                      <strong>{p.name}</strong>
                      <small>
                        {p.events} {p.events === 1 ? "event" : "events"}
                      </small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : null}
      <WebPostsBlock signedIn={!!me} topic="nightlife" limit={4} />
    </div>
  );
}
