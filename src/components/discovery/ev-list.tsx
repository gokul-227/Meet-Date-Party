"use client";
// Day-grouped event rows (sticky day headers), used by /events and /nightlife.
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { eventCover } from "@/lib/media/covers";
import { useState } from "react";
import { Bookmark, BookmarkCheck, CircleCheck, MapPin, Star, Ticket, Users } from "lucide-react";
import { api } from "@/lib/client";
import { eventTime, fmtDate, priceText, type EventCardT } from "./ev-common";

export function dayKey(e: EventCardT) {
  return fmtDate(e.startsAt, e.timezone, { weekday: "short", day: "numeric", month: "short" }).toUpperCase();
}

/** Interested toggle. `wide` is the card's full-width grey button with a word; the default is the small round one in rows. */
export function InterestedButton({ e, signedIn, onChange, wide }: { e: EventCardT; signedIn: boolean; onChange?: (s: string | null) => void; wide?: boolean }) {
  const [status, setStatus] = useState(e.myRsvp ?? null),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const on = status === "INTERESTED" || status === "GOING";
  if (!signedIn)
    return wide ? (
      <Link className="ev-card__btn" href={`/login?next=${encodeURIComponent("/events/" + e.slug)}`} aria-label={`Sign in to mark ${e.title} as interested`}>
        <Star size={18} aria-hidden /> Interested
      </Link>
    ) : (
      <Link className="ev-bm" href="/login" aria-label={`Sign in to mark ${e.title} as interested`}>
        <Bookmark size={18} />
      </Link>
    );
  return (
    <button
      className={(wide ? "ev-card__btn" : "ev-bm") + (on ? (wide ? " is-on" : " ev-bm-on") : "")}
      aria-pressed={on}
      aria-label={on ? `${status === "GOING" ? "Going to" : "Interested in"} ${e.title}` : `Mark ${e.title} as interested`}
      title={err || (status === "GOING" ? "You're going (manage on the event page)" : on ? "Remove interest" : "Interested")}
      disabled={busy || status === "GOING"}
      onClick={async (ev) => {
        ev.preventDefault();
        setBusy(true);
        setErr("");
        try {
          const r = await api<{ status: string | null }>(`events/${e.id}/rsvp`, { status: on ? "NONE" : "INTERESTED" });
          setStatus(r.status);
          onChange?.(r.status);
        } catch (x) {
          setErr((x as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {wide ? (
        <>
          {status === "GOING" ? <CircleCheck size={18} aria-hidden /> : <Star size={18} aria-hidden fill={on ? "currentColor" : "none"} />}
          {status === "GOING" ? "Going" : "Interested"}
        </>
      ) : on ? (
        <BookmarkCheck size={18} />
      ) : (
        <Bookmark size={18} />
      )}
    </button>
  );
}

export function EventRow({ e, signedIn, adult, priority }: { e: EventCardT; signedIn: boolean; adult?: boolean; priority?: boolean }) {
  const href = `/events/${e.slug}${e.isAdult && adult ? "?adult=1" : ""}`;
  return (
    <article className="ev-row-item">
      <Link href={href} className="ev-row-thumb" tabIndex={-1} aria-hidden>
        <RemoteImg src={eventCover(e).src} width={112} height={112} sizes="112px" preload={priority} />
      </Link>
      <div className="ev-row-main">
        <div className="ev-row-top">
          <h3>
            <Link href={href}>{e.title}</Link>
          </h3>
          <InterestedButton e={e} signedIn={signedIn} />
        </div>
        {e.artists.length > 0 && <p className="ev-lineup">{e.artists.map((a) => a.name).join(", ")}</p>}
        <p className="ev-row-meta">
          <time dateTime={e.startsAt}>{eventTime(e)}</time>
          {(e.venue || e.venueName) && (
            <>
              {" · "}
              <MapPin size={13} aria-hidden />{" "}
              {e.venue ? <Link href={`/venues/${e.venue.slug}`}>{e.venue.name}</Link> : e.venueName}
            </>
          )}
          {" · "}
          <Ticket size={13} aria-hidden /> {priceText(e)}
          {e.counts.interested + e.counts.going > 0 && (
            <>
              {" · "}
              <Users size={13} aria-hidden /> {e.counts.interested + e.counts.going}
            </>
          )}
          {e.distanceKm != null && ` · ${e.distanceKm} km`}
        </p>
        <p className="ev-badges">
          {e.isAdult && <span className="mdp-badge mdp-adult">18+</span>}
          {e.status === "CANCELED" && <span className="mdp-badge ev-canceled">Canceled</span>}
          <span className="mdp-badge ev-srcbadge" title={e.source.label}>
            {e.source.kind === "user" ? "User-submitted" : e.source.label}
          </span>
        </p>
      </div>
    </article>
  );
}

const ONGOING = "Ongoing";
export function DayGroupedList({ items, signedIn, adult }: { items: EventCardT[]; signedIn: boolean; adult?: boolean }) {
  const groups: [string, EventCardT[]][] = [];
  // Events running for more than 14 days never lead a day: they go last, under "Ongoing".
  const ordered = [...items.filter((e) => !e.longRunning), ...items.filter((e) => e.longRunning)];
  // Only the first thumbnail can be above the fold on phones: load it eagerly, lazy-load the rest.
  const firstImage = ordered[0]?.id;
  for (const e of ordered) {
    const k = e.longRunning ? ONGOING : dayKey(e);
    const g = groups[groups.length - 1];
    if (g && g[0] === k) g[1].push(e);
    else groups.push([k, [e]]);
  }
  return (
    <div className="ev-days">
      {groups.map(([day, list]) => (
        <section key={day + list[0].id} aria-label={day}>
          <h2 className="ev-dayhead">
            {day === ONGOING ? day : <time dateTime={list[0].startsAt.slice(0, 10)}>{day}</time>}
          </h2>
          {list.map((e) => (
            <EventRow key={e.id} e={e} signedIn={signedIn} adult={adult} priority={e.id === firstImage} />
          ))}
        </section>
      ))}
    </div>
  );
}
