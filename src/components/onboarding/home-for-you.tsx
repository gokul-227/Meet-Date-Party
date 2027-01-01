"use client";
// Personalised top of Home: "Happening near you" (real imported events this week in the viewer's city, matched to
// their interests), things-to-do shortcuts and suggested communities. Never shows an empty block: when the city has
// nothing matching it falls back to all events this week, and without a city it asks the viewer to pick one.
import { communityCover } from "@/lib/media/covers";
import { RemoteImg } from "@/components/remote-img";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { isOfficial, memberText, showOfficialBadge } from "@/lib/official";
import { TONIGHT, TOPICS, thingsToDoHref, topicBySlug } from "@/lib/things-to-do";
import { CitySelector, useCity } from "@/components/discovery/shell-widgets";
import { Button } from "@/components/ui";
import { MiniEventTile, type MiniEvent } from "./mini-event";
import "./onboarding.css";

type Profile = { homeCity: { slug: string; name: string } | null; interests: string[]; intents: string[] };
type Ev = { allDay?: boolean; timeNotGiven?: boolean; slug: string; title: string; startsAt: string; timezone: string; venueName: string; imageUrl: string; category?: string; city: { name: string } | null };
type Comm = { id: string; slug: string; name: string; category: string; memberCount: number; owner?: { username?: string } };

const toMini = (e: Ev): MiniEvent => ({ allDay: e.allDay, timeNotGiven: e.timeNotGiven, slug: e.slug, title: e.title, startsAt: e.startsAt, timezone: e.timezone, place: e.venueName || e.city?.name || "", imageUrl: e.imageUrl, category: e.category });

export function HomeForYou() {
  const local = useCity();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [events, setEvents] = useState<MiniEvent[] | null>(null);
  const [comms, setComms] = useState<Comm[] | null>(null);
  useEffect(() => {
    api<Profile>("profile/me")
      .then(setProfile)
      .catch(() => setProfile(null));
  }, []);
  const city = local ? { slug: local.slug, name: local.name } : (profile?.homeCity ?? null);
  const interests = (profile?.interests ?? []).filter((s) => topicBySlug(s));
  const cats = [...new Set(interests.flatMap((s) => topicBySlug(s)?.categories ?? []))].join(",");
  useEffect(() => {
    if (!city || profile === undefined) return;
    let live = true;
    const base = `events?city=${encodeURIComponent(city.slug)}&preset=this-week&limit=6`;
    (async () => {
      let r = cats ? await api<{ items: Ev[] }>(`${base}&category=${encodeURIComponent(cats)}`).catch(() => ({ items: [] as Ev[] })) : { items: [] as Ev[] };
      if (r.items.length < 3) r = await api<{ items: Ev[] }>(base).catch(() => ({ items: [] as Ev[] }));
      if (r.items.length === 0) r = await api<{ items: Ev[] }>(`events?city=${encodeURIComponent(city.slug)}&limit=6`).catch(() => ({ items: [] as Ev[] }));
      if (live) setEvents(r.items.map(toMini));
    })();
    api<{ items: Comm[] }>(`communities?city=${encodeURIComponent(city.slug)}&limit=4`)
      .then((r) => live && setComms(r.items))
      .catch(() => live && setComms([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city?.slug, cats, profile === undefined]);

  if (profile === undefined) return null;
  const needsSetup = !profile?.homeCity && !(profile?.interests.length ?? 0);
  const topics = (interests.length ? interests : ["concerts", "nightlife", "food-drink", "art"]).map((s) => topicBySlug(s)!).filter(Boolean);
  const dating = profile?.intents.includes("DATING");
  return (
    <div className="hfy">
      {needsSetup && (
        <section className="hfy-card hfy-banner" aria-label="Personalise Home">
          <p className="hfy-muted">
            <strong>Make Home yours.</strong> Pick your city and interests to see what&apos;s on near you.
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
              <CitySelector /> Pick any city, or <Link href="/things-to-do">browse things to do by city</Link>.
            </p>
          </section>
        )
      ) : (
        <>
          <section className="hfy-card" aria-labelledby="hfy-near">
            <div className="hfy-head">
              <h2 id="hfy-near">Happening near you in {city.name}</h2>
              <Link href={`/events?city=${city.slug}`}>See all</Link>
            </div>
            {events === null ? (
              <p className="hfy-muted">Loading events…</p>
            ) : events.length ? (
              <div className="hfy-evs">
                {events.map((e) => (
                  <MiniEventTile key={e.slug} e={e} />
                ))}
              </div>
            ) : (
              <p className="hfy-muted">
                No events listed in {city.name} yet. <Link href="/things-to-do">See cities with the most going on</Link>.
              </p>
            )}
          </section>
          <section className="hfy-card" aria-labelledby="hfy-ttd">
            <div className="hfy-head">
              <h2 id="hfy-ttd">Things to do in {city.name}</h2>
              <Link href={thingsToDoHref(city.slug)}>This week</Link>
            </div>
            <nav className="hfy-links" aria-label={`Things to do in ${city.name}`}>
              <Link href={thingsToDoHref(city.slug, TONIGHT)}>Tonight</Link>
              {topics.map((t) => (
                <Link key={t.slug} href={thingsToDoHref(city.slug, t.slug)}>
                  {t.label}
                </Link>
              ))}
              {dating && !interests.includes("singles") && <Link href={thingsToDoHref(city.slug, "singles")}>{TOPICS.find((t) => t.slug === "singles")?.label}</Link>}
              {dating && <Link href="/dating">Dating</Link>}
              <Link href="/go-together">Find people to go with</Link>
            </nav>
          </section>
          <section className="hfy-card" aria-labelledby="hfy-comms">
            <div className="hfy-head">
              <h2 id="hfy-comms">Communities in {city.name}</h2>
              <Link href="/communities">Discover</Link>
            </div>
            {comms === null ? (
              <p className="hfy-muted">Loading…</p>
            ) : comms.length ? (
              <ul className="hfy-comms">
                {comms.map((c) => (
                  <li key={c.id}>
                    <Link href={`/communities/${c.slug}`}>
                      <span className="hfy-dot hfy-dot--img" aria-hidden="true">
                        <RemoteImg src={communityCover(c, isOfficial(c.owner)).src} width={48} height={48} sizes="48px" />
                      </span>
                      <span>
                        <strong>{c.name}</strong>
                        {showOfficialBadge(c) && <span className="hfy-official">Official</span>}
                        <small>{memberText(c.memberCount)}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hfy-muted">
                No communities in {city.name} yet. <Link href="/communities/new">Start one</Link> or <Link href="/communities">browse all</Link>.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
