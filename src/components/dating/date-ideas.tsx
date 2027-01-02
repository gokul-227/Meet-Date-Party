"use client";
// Date ideas: what two people share and a real upcoming event in their city where they could meet. Only real data:
// the interests both profiles list and the public events list. With nothing shared or no event, nothing is shown.
import { useEffect, useState } from "react";
import HostLink from "next/link";
import { CalendarHeart } from "lucide-react";
import type { Profile } from "./api";

export type DateIdea = { id: string; slug: string; title: string; startsAt: string; venueName: string; imageUrl: string; category?: string | null };

/** Up to two interests both people list, in the other person's order. Case does not matter. */
export function sharedInterests(me: Pick<Profile, "interests"> | null | undefined, p: Pick<Profile, "interests">, max = 2) {
  const mine = new Set((me?.interests || []).map((x) => x.trim().toLowerCase()));
  return (p.interests || []).filter((x) => mine.has(x.trim().toLowerCase())).slice(0, max);
}

/** The event best suited to two people: one whose title or kind names a shared interest, else the soonest one. */
export function pickIdea(events: DateIdea[], shared: string[], now = Date.now()): DateIdea | null {
  const upcoming = events.filter((e) => new Date(e.startsAt).getTime() > now);
  const words = shared.map((s) => s.toLowerCase());
  const fits = upcoming.find((e) => words.some((w) => `${e.title} ${e.category || ""}`.toLowerCase().includes(w)));
  return fits || upcoming[0] || null;
}

export const ideaWhen = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** The chat message a one-tap invitation sends: what, where, when and the link. */
export function inviteText(e: DateIdea, origin = typeof location === "undefined" ? "" : location.origin) {
  const when = new Date(e.startsAt).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  return `Date idea: ${e.title}${e.venueName ? ` at ${e.venueName}` : ""}, ${when}. Want to go together? ${origin}/events/${e.slug}`;
}

const cache = new Map<string, Promise<DateIdea[]>>();
function loadCity(city: string): Promise<DateIdea[]> {
  const slug = city.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
  if (!slug) return Promise.resolve([]);
  if (!cache.has(slug))
    cache.set(
      slug,
      fetch(`/api/events?city=${encodeURIComponent(slug)}&limit=12`, { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d: { items?: DateIdea[] }) => d.items || [])
        .catch(() => []),
    );
  return cache.get(slug)!;
}

/** The date idea for one person: shared interests and an event in their city. Loads once per city. */
export function useDateIdea(me: Profile | null | undefined, p: Profile | null | undefined) {
  const [events, setEvents] = useState<{ city: string; items: DateIdea[] } | null>(null);
  const city = p?.city || me?.city || "";
  useEffect(() => {
    if (!city) return;
    let alive = true;
    void loadCity(city).then((items) => alive && setEvents({ city, items }));
    return () => {
      alive = false;
    };
  }, [city]);
  const shared = p ? sharedInterests(me, p) : [];
  const idea = events && events.city === city ? pickIdea(events.items, shared) : null;
  return { shared, idea };
}

/**
 * Splits a chat message that ends in a link to one of this site's events (a date idea) into its words and the
 * event address. Links to any other site stay plain text.
 */
export function splitEventLink(body: string, origin: string): { text: string; href: string } | null {
  const m = body.match(/\s(https?:\/\/[^\s]+)\s*$/);
  if (!m) return null;
  let url: URL;
  try {
    url = new URL(m[1]);
  } catch {
    return null;
  }
  if (url.origin !== origin || !/^\/events\/[a-z0-9-]+\/?$/i.test(url.pathname)) return null;
  return { text: body.slice(0, m.index).trim(), href: url.pathname };
}

/** A chat message; a date idea's event link becomes a tappable "See the event". */
export function MessageText({ body }: { body: string }) {
  const split = typeof location === "undefined" ? null : splitEventLink(body, location.origin);
  if (!split) return <>{body}</>;
  return (
    <>
      {split.text}{" "}
      <HostLink className="dt-msg__event" href={split.href}>
        <CalendarHeart size={15} aria-hidden="true" /> See the event
      </HostLink>
    </>
  );
}
