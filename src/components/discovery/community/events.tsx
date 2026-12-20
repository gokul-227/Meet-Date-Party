"use client";
import Link from "next/link";
import { Empty, ErrorBox, Skeleton, useApi, when } from "../soc-ui";
import { type EventLite } from "./types";

export function EventList({ items }: { items: EventLite[] }) {
  return (
    <div className="mdp-grid">
      {items.map((e) => (
        <Link key={e.id} className="mdp-tile" href={`/events/${e.slug}`}>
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
