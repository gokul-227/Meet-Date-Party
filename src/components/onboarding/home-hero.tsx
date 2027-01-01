"use client";
// The one thing that matters now, on top of the signed-in Home: the viewer's own next night out this week, else the
// next event in their city, as a large picture with two ways on. Without a city or events it says what to do first. Its height is fixed by CSS, so
// nothing below moves when the event arrives.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Ticket, UsersRound } from "lucide-react";
import { api } from "@/lib/client";
import { eventCover } from "@/lib/media/covers";
import { dayOnlyLabel } from "@/lib/day-only";
import { RemoteImg } from "@/components/remote-img";
import { HeadArt } from "@/components/artwork/head-art";
import { CitySelector, useCity } from "@/components/discovery/shell-widgets";

type Ev = { id: string; status?: string; allDay?: boolean; timeNotGiven?: boolean; slug: string; title: string; startsAt: string; timezone: string; venueName: string; imageUrl: string; category?: string };

function when(e: Ev) {
  const fmt = (o: Intl.DateTimeFormatOptions, d = new Date(e.startsAt)) => new Intl.DateTimeFormat("en-GB", { timeZone: e.timezone, ...o }).format(d);
  const key = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const day = fmt(key) === fmt(key, new Date()) ? "Today" : fmt({ weekday: "long", day: "numeric", month: "long" });
  return `${day}, ${e.allDay ? dayOnlyLabel(e).toLowerCase() : fmt({ hour: "2-digit", minute: "2-digit" })}`;
}

/** The viewer's own next event within a week, so Home opens with the plan they already have. */
async function myNext(): Promise<Ev | null> {
  const rows = await api<{ status: string; event: Ev }[]>("tickets").catch(() => []);
  const now = Date.now();
  const next = rows.find((t) => t.status === "GOING" && t.event.status !== "CANCELED" && new Date(t.event.startsAt).getTime() > now - 3 * 3600000);
  return next && new Date(next.event.startsAt).getTime() < now + 7 * 86400000 ? next.event : null;
}

export function HomeHero({ onPick }: { onPick?: (slug: string) => void }) {
  const city = useCity();
  const slug = city?.slug;
  const [found, setFound] = useState<{ slug: string; event: Ev | null } | null>(null);
  const [mine, setMine] = useState<Ev | null>(null);
  useEffect(() => {
    let live = true;
    void myNext().then((e) => live && setMine(e));
    return () => {
      live = false;
    };
  }, []);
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
  const event = mine ?? (slug && found?.slug === slug ? found.event : null);
  const picked = event?.slug;
  useEffect(() => {
    if (picked) onPick?.(picked);
  }, [picked, onPick]);
  if (event)
    return (
      <section className="look-hero" aria-label={mine ? "Your next night out" : "Next up near you"}>
        <RemoteImg className="look-hero__img" src={eventCover(event).src} fill sizes="(max-width: 900px) 100vw, 800px" preload />
        <p className="look-hero__when">{mine ? `You’re going: ${when(event)}` : when(event)}</p>
        <h2>{event.title}</h2>
        {event.venueName && <p>{event.venueName}</p>}
        <div className="look-hero__acts">
          {mine ? (
            <Link className="look-hero__main" href="/events/tickets"><Ticket size={18} aria-hidden /> Show my ticket</Link>
          ) : (
            <Link className="look-hero__main" href={`/events/${event.slug}`}>See the event <ArrowRight size={18} aria-hidden /></Link>
          )}
          <Link className="look-hero__more" href={`/go-together/event/${event.id}`}><UsersRound size={18} aria-hidden /> Find company</Link>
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
