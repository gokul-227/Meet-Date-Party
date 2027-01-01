"use client";
// Personalised top of Home: what is on near the viewer as a row of pictures (this week first, matched to their
// interests), with quick filters on top, and communities where the right column is not there to show them. Never shows an empty block: when the city has
// nothing matching it falls back to all events this week, and without a city it asks the viewer to pick one.
import { communityCover, eventCover } from "@/lib/media/covers";
import { RemoteImg } from "@/components/remote-img";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { isOfficial, memberText, showOfficialBadge } from "@/lib/official";
import { dayOnlyLabel } from "@/lib/day-only";
import {
  TONIGHT,
  TOPICS,
  thingsToDoHref,
  topicBySlug,
} from "@/lib/things-to-do";
import { CitySelector, useCity } from "@/components/discovery/shell-widgets";
import { Button } from "@/components/ui";
import { when } from "./mini-event";
import type { MiniEvent } from "./mini-event";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "./onboarding.css";

type Profile = {
  homeCity: { slug: string; name: string } | null;
  interests: string[];
  intents: string[];
};
type Ev = {
  allDay?: boolean;
  timeNotGiven?: boolean;
  slug: string;
  title: string;
  startsAt: string;
  timezone: string;
  venueName: string;
  imageUrl: string;
  category?: string;
  city: { name: string } | null;
};
type Comm = {
  id: string;
  slug: string;
  name: string;
  category: string;
  memberCount: number;
  owner?: { username?: string };
};

const toMini = (e: Ev): MiniEvent => ({
  allDay: e.allDay,
  timeNotGiven: e.timeNotGiven,
  slug: e.slug,
  title: e.title,
  startsAt: e.startsAt,
  timezone: e.timezone,
  place: e.venueName || e.city?.name || "",
  imageUrl: e.imageUrl,
  category: e.category,
});

export function HomeForYou({ skip }: { skip?: string } = {}) {
  const local = useCity();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [events, setEvents] = useState<MiniEvent[] | null>(null);
  const [comms, setComms] = useState<Comm[] | null>(null);
  useEffect(() => {
    api<Profile>("profile/me")
      .then(setProfile)
      .catch(() => setProfile(null));
  }, []);
  const city = local
    ? { slug: local.slug, name: local.name }
    : (profile?.homeCity ?? null);
  const interests = (profile?.interests ?? []).filter((s) => topicBySlug(s));
  const cats = [
    ...new Set(interests.flatMap((s) => topicBySlug(s)?.categories ?? [])),
  ].join(",");
  useEffect(() => {
    if (!city || profile === undefined) return;
    let live = true;
    const base = `events?city=${encodeURIComponent(city.slug)}&preset=this-week&limit=9`;
    (async () => {
      let r = cats
        ? await api<{ items: Ev[] }>(
            `${base}&category=${encodeURIComponent(cats)}`,
          ).catch(() => ({ items: [] as Ev[] }))
        : { items: [] as Ev[] };
      if (r.items.length < 3)
        r = await api<{ items: Ev[] }>(base).catch(() => ({
          items: [] as Ev[],
        }));
      if (r.items.length < 4)
        r = await api<{ items: Ev[] }>(
          `events?city=${encodeURIComponent(city.slug)}&limit=9`,
        ).catch(() => ({ items: [] as Ev[] }));
      if (live) setEvents(r.items.map(toMini));
    })();
    api<{ items: Comm[] }>(
      `communities?city=${encodeURIComponent(city.slug)}&limit=4`,
    )
      .then((r) => live && setComms(r.items))
      .catch(() => live && setComms([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city?.slug, cats, profile === undefined]);

  if (profile === undefined) return null;
  const needsSetup = !profile?.homeCity && !(profile?.interests.length ?? 0);
  const topics = (
    interests.length
      ? interests
      : ["concerts", "nightlife", "food-drink", "art"]
  )
    .map((s) => topicBySlug(s)!)
    .filter(Boolean);
  const dating = profile?.intents.includes("DATING");
  // The large picture on top already shows one of these.
  const shown = (events ?? []).filter((e) => e.slug !== skip).slice(0, 8);
  return (
    <div className="hfy">
      {needsSetup && (
        <section className="hfy-card hfy-banner" aria-label="Personalise Home">
          <p className="hfy-muted">
            <strong>Make Home yours.</strong> Pick your city and interests to
            see what&apos;s on near you.
          </p>
          <Button variant="primary" href="/welcome?next=/home">
            Personalise
          </Button>
        </section>
      )}
      {!city ? (
        !needsSetup && (
          <section className="hfy-card">
            <p className="hfy-muted">
              <CitySelector /> Pick any city, or{" "}
              <Link href="/things-to-do">browse things to do by city</Link>.
            </p>
          </section>
        )
      ) : (
        <>
          <section className="hm-row" aria-labelledby="hfy-near">
            <div className="hm-row__head">
              <h2 id="hfy-near">On in {city.name}</h2>
              <Link href={`/events?city=${city.slug}`}>See all</Link>
            </div>
            <nav
              className="evj-row"
              aria-label={`Things to do in ${city.name}`}
            >
              <Link href={thingsToDoHref(city.slug, TONIGHT)}>Tonight</Link>
              <Link href={thingsToDoHref(city.slug)}>This week</Link>
              {topics.map((t) => (
                <Link key={t.slug} href={thingsToDoHref(city.slug, t.slug)}>
                  {t.label}
                </Link>
              ))}
              {dating && !interests.includes("singles") && (
                <Link href={thingsToDoHref(city.slug, "singles")}>
                  {TOPICS.find((t) => t.slug === "singles")?.label}
                </Link>
              )}
              {dating && <Link href="/dating">Dating</Link>}
            </nav>
            {events === null ? (
              <div className="hm-rail" aria-hidden="true">
                {[1, 2, 3].map((i) => (
                  <span key={i} className="goj-plan" />
                ))}
              </div>
            ) : shown.length ? (
              <ul className="hm-rail" aria-labelledby="hfy-near">
                {shown.map((e) => (
                  <li key={e.slug}>
                    <Link className="goj-plan" href={`/events/${e.slug}`}>
                      <RemoteImg src={eventCover(e).src} fill sizes="270px" />
                      <time dateTime={e.startsAt} suppressHydrationWarning>
                        {e.allDay
                          ? dayOnlyLabel(e)
                          : when(e.startsAt, e.timezone)}
                      </time>
                      <strong>{e.title}</strong>
                      {e.place && e.place !== e.title && <span>{e.place}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pro-none">
                Nothing more listed yet.{" "}
                <Link href="/events/new">Host something</Link> or{" "}
                <Link href="/things-to-do">see other cities</Link>.
              </p>
            )}
          </section>
          {!!comms?.length && (
            <section className="hm-row hm-narrow" aria-labelledby="hfy-comms">
              <div className="hm-row__head">
                <h2 id="hfy-comms">Groups in {city.name}</h2>
                <Link href="/communities">See all</Link>
              </div>
              <ul className="hm-rail">
                {comms.map((c) => (
                  <li key={c.id}>
                    <Link className="goj-plan" href={`/communities/${c.slug}`}>
                      <RemoteImg
                        src={communityCover(c, isOfficial(c.owner)).src}
                        fill
                        sizes="270px"
                      />
                      {showOfficialBadge(c) && <em>Official</em>}
                      <strong>{c.name}</strong>
                      <span>{memberText(c.memberCount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
