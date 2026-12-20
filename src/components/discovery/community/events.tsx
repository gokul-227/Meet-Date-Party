"use client";
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { eventCover } from "@/lib/media/covers";
import { Empty, ErrorBox, Skeleton, useApi, when } from "../soc-ui";
import { type EventLite } from "./types";

export function EventList({ items }: { items: EventLite[] }) {
  return (
    <div className="mdp-grid">
      {items.map((e) => (
        <Link key={e.id} className="mdp-tile soc-outing" href={`/events/${e.slug}`}>
          <div className="soc-outing-cover" aria-hidden="true">
            <RemoteImg className="soc-outing-img" src={eventCover(e).src} fill sizes="(max-width: 600px) 100vw, 360px" />
          </div>
          <div className="mdp-tile-body">
            <span className="mdp-kicker">{when(e.startsAt, e.timezone)}</span>
            <strong>{e.title}</strong>
            <span className="mdp-muted">
              {[e.venueName, e.city?.name].filter(Boolean).join(" · ")}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
export function CommunityEvents({ slug }: { slug: string }) {
  const { data, error, loading, reload } = useApi<{ items: EventLite[] }>(
    `communities/${slug}/events`,
  );
  if (loading) return <Skeleton rows={2} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data?.items.length)
    return (
      <Empty art="calendar" title="No upcoming events">
        Organizers can link events to this community when they create them.
      </Empty>
    );
  return <EventList items={data.items} />;
}

/** Side panel: the next three events of the community. Nothing is shown when none are planned. */
export function NextCommunityEvents({ slug, onAll }: { slug: string; onAll: () => void }) {
  const { data } = useApi<{ items: EventLite[] }>(`communities/${slug}/events`);
  if (!data?.items.length) return null;
  return (
    <section className="mdp-card" aria-labelledby="side-events">
      <h2 id="side-events">Coming up</h2>
      <ul className="soc-next">
        {data.items.slice(0, 3).map((e) => (
          <li key={e.id}>
            <Link href={`/events/${e.slug}`}>
              <RemoteImg src={eventCover(e).src} width={64} height={48} sizes="64px" />
              <span>
                <strong>{e.title}</strong>
                <small>{when(e.startsAt, e.timezone)}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" className="mdp-btn" onClick={onAll}>
        All community events
      </button>
    </section>
  );
}
