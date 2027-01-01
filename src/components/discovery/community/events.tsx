"use client";
import "@/app/go-journey.css";
import { CalendarPlus } from "lucide-react";
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { eventCover } from "@/lib/media/covers";
import { ErrorBox, Skeleton, useAction, useApi, when } from "../soc-ui";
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
export function CommunityEvents({ slug, canPlan, canManage }: { slug: string; canPlan: boolean; canManage: boolean }) {
  const { data, error, loading, reload } = useApi<{ items: (EventLite & { mine?: boolean })[] }>(`communities/${slug}/events`);
  const act = useAction();
  if (loading) return <Skeleton rows={2} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const plan = canPlan && (
    <Link className="mdp-btn mdp-primary" href={`/events/new?community=${encodeURIComponent(slug)}`}>
      <CalendarPlus size={20} aria-hidden /> Plan an event
    </Link>
  );
  if (!data?.items.length)
    return (
      <section className="goj-first">
        <h2>{canPlan ? "Plan the first get-together" : "No events planned yet"}</h2>
        <p>{canPlan ? "Everyone in the group sees it here." : "Members can plan one at any time."}</p>
        {plan}
      </section>
    );
  return (
    <>
      <ErrorBox error={act.error} />
      <div className="goj-plans">
        {data.items.map((e) => (
          <div key={e.id} className="cmy-event">
            <Link className="goj-plan" href={`/events/${e.slug}`}>
              <RemoteImg src={eventCover(e).src} alt="" fill sizes="(max-width: 600px) 100vw, 400px" />
              <time dateTime={e.startsAt}>{when(e.startsAt, e.timezone)}</time>
              <strong>{e.title}</strong>
              <span>{[e.venueName, e.city?.name].filter(Boolean).join(" · ")}</span>
            </Link>
            {(e.mine || canManage) && (
              <button
                type="button"
                className="mdp-btn"
                disabled={act.busy}
                aria-label={`Take ${e.title} out of this community`}
                onClick={async () => (await act.run(`communities/${slug}/events-remove`, { eventId: e.id })) && reload()}
              >
                Take out
              </button>
            )}
          </div>
        ))}
      </div>
      {plan && <div className="mdp-actions">{plan}</div>}
    </>
  );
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
