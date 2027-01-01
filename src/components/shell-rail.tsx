"use client";
// Default right rail for "feed" and "rail" layout pages: upcoming events near you, suggested communities, contacts.
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { communityCover, eventCover } from "@/lib/media/covers";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { memberText } from "@/lib/official";
import { useCity } from "./discovery/shell-widgets";
import { Avatar } from "./ui/avatar";
import { ListSkeleton } from "./ui/skeleton";

import type { SocialUser } from "./social-shell";

type RailEvent = { id: string; slug: string; title: string; startsAt: string; timezone: string; imageUrl: string; venueName: string; venue: { name: string } | null };
type RailCommunity = { id: string; slug: string; name: string; memberCount: number };
type Contact = { id: string; name: string; username: string; avatarId: string | null; href: string };

/** Fetches once per key; failures resolve to null so a rail section never breaks the page. */
function useLoad<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data: T | null }>({ path: null, data: null });
  useEffect(() => {
    if (!path) return;
    let alive = true;
    api<T>(path)
      .then((data) => alive && setState({ path, data }))
      .catch(() => alive && setState({ path, data: null }));
    return () => {
      alive = false;
    };
  }, [path]);
  return { data: state.path === path ? state.data : null, loading: !!path && state.path !== path };
}

function RailSection({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="mdp-rail-section">
      <div className="mdp-rail-section__head">
        <h2>{title}</h2>
        {href && <Link href={href}>See all</Link>}
      </div>
      {children}
    </section>
  );
}

export function ShellRightRail({ user, events: withEvents = true }: { user: SocialUser | null; events?: boolean }) {
  const city = useCity();
  const events = useLoad<{ items: RailEvent[] }>(!withEvents ? null : city ? `events?city=${city.slug}&limit=4` : "events?limit=4");
  const comms = useLoad<{ items: RailCommunity[] }>(city ? `communities?city=${city.slug}&limit=4` : "communities?limit=4");
  const convs = useLoad<{ id: string; other: Contact; unread: number }[]>(user ? "conversations" : null);
  const creators = useLoad<Contact[]>("creators");
  const contacts: Contact[] = (convs.data ?? []).length
    ? convs.data!.slice(0, 8).map((c) => ({ ...c.other, href: "/messages?conversation=" + c.id }))
    : (creators.data ?? []).slice(0, 6).map((c) => ({ ...c, href: "/" + c.username }));
  return (
    <>
      <div className="mdp-rail-promo">
        <h2>Bring people together</h2>
        <p>Host an event or launch a free community in your city today.</p>
        <Link className="mdp-rail-promo__btn" href="/communities/new">
          Create community
        </Link>
      </div>
      {/* Home shows the same events as pictures in its main column. */}
      {withEvents && (
        <>
      <RailSection title={city ? `Events in ${city.name}` : "Upcoming events"} href="/events">
        {events.loading ? (
          <ListSkeleton rows={3} />
        ) : events.data?.items.length ? (
          events.data.items.map((e) => {
            const d = new Date(e.startsAt);
            return (
              <Link key={e.id} className="mdp-rail-event" href={`/events/${e.slug}`}>
                <span className="mdp-rail-event__img">
                  <RemoteImg src={eventCover(e).src} width={64} height={64} sizes="64px" />
                </span>
                <span className="mdp-rail-event__text">
                  <small>
                    {d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: e.timezone })}
                  </small>
                  <strong>{e.title}</strong>
                  <span>{e.venue?.name ?? e.venueName}</span>
                </span>
              </Link>
            );
          })
        ) : (
          <p className="mdp-rail-empty">
            No upcoming events yet. <Link href="/events/new">Create one</Link>
          </p>
        )}
      </RailSection>
      <div className="mdp-rail-divider" />
        </>
      )}
      <RailSection title="Communities for you" href="/communities">
        {comms.loading ? (
          <ListSkeleton rows={2} />
        ) : comms.data?.items.length ? (
          comms.data.items.map((c) => (
            <Link key={c.id} className="mdp-rail-row" href={`/communities/${c.slug}`}>
              <span className="mdp-rail-comm" aria-hidden="true">
                <RemoteImg src={communityCover(c).src} width={36} height={36} sizes="36px" />
              </span>
              <span className="mdp-rail-row__text">
                <strong>{c.name}</strong>
                <small>{memberText(c.memberCount)}</small>
              </span>
            </Link>
          ))
        ) : (
          <p className="mdp-rail-empty">
            No communities yet. <Link href="/communities/new">Start one</Link>
          </p>
        )}
      </RailSection>
      <div className="mdp-rail-divider" />
      <RailSection title={convs.data?.length ? "Contacts" : "People to follow"}>
        {creators.loading && convs.loading ? (
          <ListSkeleton rows={3} />
        ) : contacts.length ? (
          contacts.map((c) => (
            <Link key={c.id} className="mdp-rail-row" href={c.href}>
              <Avatar user={c} size={36} />
              <span className="mdp-rail-row__text">
                <strong>{c.name}</strong>
              </span>
            </Link>
          ))
        ) : (
          <p className="mdp-rail-empty">
            No one to suggest yet. <Link href="/communities">Join a community</Link> to meet people.
          </p>
        )}
      </RailSection>
    </>
  );
}
