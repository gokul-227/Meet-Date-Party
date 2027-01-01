"use client";
// The one thing that matters now, on top of the signed-in Home: the next event this week in the viewer's city as a
// large picture, with two ways on. Without a city or events it says what to do first. Its height is fixed by CSS, so
// nothing below moves when the event arrives.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, UsersRound } from "lucide-react";
import { api } from "@/lib/client";
import { eventCover } from "@/lib/media/covers";
import { dayOnlyLabel } from "@/lib/day-only";
import { RemoteImg } from "@/components/remote-img";
import { HeadArt } from "@/components/artwork/head-art";
import { CitySelector, useCity } from "@/components/discovery/shell-widgets";

type Ev = { allDay?: boolean; timeNotGiven?: boolean; slug: string; title: string; startsAt: string; timezone: string; venueName: string; imageUrl: string; category?: string };

function when(e: Ev) {
  const fmt = (o: Intl.DateTimeFormatOptions, d = new Date(e.startsAt)) => new Intl.DateTimeFormat("en-GB", { timeZone: e.timezone, ...o }).format(d);
  const key = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const day = fmt(key) === fmt(key, new Date()) ? "Today" : fmt({ weekday: "long", day: "numeric", month: "long" });
  return `${day}, ${e.allDay ? dayOnlyLabel(e).toLowerCase() : fmt({ hour: "2-digit", minute: "2-digit" })}`;
}

export function HomeHero() {
  const city = useCity();
  const slug = city?.slug;
  const [found, setFound] = useState<{ slug: string; event: Ev | null } | null>(null);
  useEffect(() => {
    if (!slug) return;
    let live = true;
    api<{ items: Ev[] }>(`events?city=${encodeURIComponent(slug)}&preset=this-week&limit=6`)
      // A plan you can still join comes before one that has already started.
      .then((r) => live && setFound({ slug, event: r.items.find((e) => new Date(e.startsAt).getTime() > Date.now()) ?? r.items[0] ?? null }))
      .catch(() => live && setFound({ slug, event: null }));
    return () => {
      live = false;
    };
  }, [slug]);
  const event = slug && found?.slug === slug ? found.event : null;
  if (event)
    return (
      <section className="look-hero" aria-label="Next up near you">
        <RemoteImg className="look-hero__img" src={eventCover(event).src} fill sizes="(max-width: 900px) 100vw, 800px" preload />
        <p className="look-hero__when">{when(event)}</p>
        <h2>{event.title}</h2>
        {event.venueName && <p>{event.venueName}</p>}
        <div className="look-hero__acts">
          <Link className="look-hero__main" href={`/events/${event.slug}`}>See the event <ArrowRight size={18} aria-hidden /></Link>
          <Link className="look-hero__more" href="/go-together"><UsersRound size={18} aria-hidden /> Find company</Link>
        </div>
      </section>
    );
  return (
    <section className="look-hero" aria-label="Start here">
      <HeadArt name="party" priority />
      <h2>{city ? `What's on in ${city.name}?` : "Where are you going out?"}</h2>
      <p>{city ? "Pick a night and see who wants to go too." : "Choose your city to see what is on near you."}</p>
      <div className="look-hero__acts">
        {city ? <Link className="look-hero__main" href={`/events?city=${city.slug}`}>See events <ArrowRight size={18} aria-hidden /></Link> : <CitySelector />}
      </div>
    </section>
  );
}
