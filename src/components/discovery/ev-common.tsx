"use client";
// Shared UI for the events, nightlife and venues modules.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePrefetched } from "./prefetch";
import { RemoteImg } from "@/components/remote-img";
import { eventCover, venueCover } from "@/lib/media/covers";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { EmptyArtName } from "@/components/artwork/empty-art";
import { Star, ShieldAlert, Handshake } from "lucide-react";
import { ShareButton } from "@/components/share/share-button";
import { InterestedButton } from "./ev-list";
import { useAuthState } from "@/components/auth-gate";
import { api } from "@/lib/client";
import { EVENT_CATEGORIES, VENUE_CATEGORIES } from "@/lib/discovery/taxonomy";
import { encodeQr, qrSvgPath } from "@/lib/discovery/events-qr";
import { Button, EmptyState, Skeleton } from "@/components/ui";
import { dayOnlyLabel } from "@/lib/day-only";

export type Person = { id: string; name: string; username: string; avatarId: string | null };
export type EventCardT = {
  id: string;
  slug: string;
  title: string;
  category: string;
  genres: string[];
  longRunning?: boolean;
  allDay?: boolean;
  timeNotGiven?: boolean;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  city: { slug: string; name: string } | null;
  venue: { slug: string; name: string; category: string } | null;
  venueName: string;
  address: string;
  isFree: boolean;
  priceMinCents: number | null;
  priceMaxCents: number | null;
  currency: string;
  imageUrl: string;
  isAdult: boolean;
  status: string;
  visibility: string;
  recurrence: string;
  organizer: { slug: string; name: string; verified: boolean } | null;
  artists: { slug: string; name: string }[];
  source: { kind: "imported" | "user"; label: string };
  counts: { going: number; interested: number; waitlist?: number };
  distanceKm?: number | null;
  myRsvp?: string | null;
};
export type VenueItemT = {
  id: string;
  slug: string;
  name: string;
  category: string;
  tags: string[];
  address: string;
  lat: number;
  lng: number;
  priceLevel: number | null;
  ratingAvg: number;
  ratingCount: number;
  imageUrl: string;
  adultOnly: boolean;
  status: string;
  openNow: boolean | null;
  neighborhood: string | null;
  city: { slug: string; name: string };
  distanceKm: number | null;
  source: { kind: "imported" | "user"; label: string };
};

/** Fetch helper with loading / error / reload. Pass null to skip. */
export function useApi<T>(path: string | null) {
  // A server-prefetched payload for this path renders on the first pass; the mount fetch is then skipped.
  const seed = usePrefetched<T>(path);
  const seeded = useRef(seed !== undefined ? path : null);
  const [data, setData] = useState<T | null>(seed ?? null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(!!path && seed === undefined),
    [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
      setLoading(false);
      return;
    }
    if (seeded.current === path && tick === 0) {
      seeded.current = null;
      return;
    }
    let live = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((d) => live && setData(d))
      .catch((e) => live && setError((e as Error).message || "Something went wrong."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

/** 18+ opt-in, remembered per browser; only meaningful when signed in (the API also requires a session). */
export function useAdultPref(signedIn: boolean) {
  const [on, setOn] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
  useEffect(() => setOn(signedIn && localStorage.getItem("mdp_adult") === "1"), [signedIn]);
  const set = (v: boolean) => {
    localStorage.setItem("mdp_adult", v ? "1" : "0");
    setOn(v);
  };
  return [on && signedIn, set] as const;
}

export function AdultToggle({ signedIn, on, set }: { signedIn: boolean; on: boolean; set: (v: boolean) => void }) {
  const path = usePathname();
  if (!signedIn)
    return (
      // A link, not a dead button: 18+ listings need an account, so this leads to sign-in and back.
      <a className="mdp-chip" href={`/login?next=${encodeURIComponent(path || "/events")}`}>
        <ShieldAlert size={14} aria-hidden /> Log in to show 18+
      </a>
    );
  return (
    <button className="mdp-chip" aria-pressed={on} onClick={() => set(!on)}>
      <ShieldAlert size={14} aria-hidden /> Show 18+
    </button>
  );
}

export const categoryLabel = (slug: string) => EVENT_CATEGORIES.find(([s]) => s === slug)?.[1] ?? slug;
export const venueCategoryLabel = (k: string) => VENUE_CATEGORIES.find(([s]) => s === k)?.[1].replace(/s \(18\+\)$/, " (18+)").replace(/s$/, "") ?? k;
export const genreLabel = (g: string) => g.replace(/-and-/g, " & ").replace(/-/g, " ");

export function fmtDate(iso: string, tz?: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) {
  try {
    return new Intl.DateTimeFormat("en-GB", { hourCycle: "h23", ...opts, timeZone: tz || undefined }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat("en-GB", { hourCycle: "h23", timeZone: tz || "UTC", ...opts }).format(new Date(iso));
  }
}
/** "Today", "Tomorrow" or the weekday for the next 6 days (in the event's time zone), otherwise null. */
export function relativeDay(iso: string, tz?: string, now = new Date()): string | null {
  const key = (d: Date) => fmtDate(d.toISOString(), tz, { year: "numeric", month: "2-digit", day: "2-digit" });
  const target = key(new Date(iso));
  for (let i = 0; i < 7; i++) {
    if (key(new Date(now.getTime() + i * 86400000)) !== target) continue;
    return i === 0 ? "Today" : i === 1 ? "Tomorrow" : fmtDate(iso, tz, { weekday: "long" });
  }
  return null;
}
/** Card/list date line: "Today · 20:00" or "Sat 12 Dec · 20:00". */
export function whenText(iso: string, tz?: string) {
  const time = fmtDate(iso, tz, { hour: "2-digit", minute: "2-digit" });
  const rel = relativeDay(iso, tz);
  return `${rel ?? fmtDate(iso, tz, { weekday: "short", day: "numeric", month: "short" })} · ${time}`;
}
export function eventTime(e: Pick<EventCardT, "allDay" | "timeNotGiven" | "startsAt" | "endsAt" | "timezone">) {
  return e.allDay ? dayOnlyLabel(e) : fmtDate(e.startsAt, e.timezone, { hour: "2-digit", minute: "2-digit" });
}
export function fmtMoney(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}
export function priceText(e: Pick<EventCardT, "isFree" | "priceMinCents" | "priceMaxCents" | "currency">) {
  if (e.isFree) return "Free";
  if (e.priceMinCents == null) return "Price not listed";
  if (e.priceMaxCents != null && e.priceMaxCents !== e.priceMinCents) return `${fmtMoney(e.priceMinCents, e.currency)}–${fmtMoney(e.priceMaxCents, e.currency)}`;
  return `From ${fmtMoney(e.priceMinCents, e.currency)}`;
}



export function DateStamp({ iso, tz }: { iso: string; tz?: string }) {
  return (
    <span className="ev-stamp" aria-hidden>
      <small>{fmtDate(iso, tz, { month: "short" })}</small>
      <b>{fmtDate(iso, tz, { day: "numeric" })}</b>
    </span>
  );
}

/** Event card in the agreed look: cover 1.91:1, accent date, two-line title, place, people, then a grey button row
 *  (Interested, Go with someone, Share). The cover and title link to the event; the buttons act on their own. */
export function EventCard({ e, adult, signedIn }: { e: EventCardT; adult?: boolean; signedIn?: boolean }) {
  const auth = useAuthState();
  const member = signedIn ?? auth.signedIn;
  const href = `/events/${e.slug}${e.isAdult && adult ? "?adult=1" : ""}`;
  const place = e.venueName ? (e.city?.name && !e.venueName.includes(e.city.name) ? `${e.venueName}, ${e.city.name}` : e.venueName) : e.city?.name || "Venue to be announced";
  const people = [e.counts.interested ? `${e.counts.interested} interested` : "", e.counts.going ? `${e.counts.going} going` : ""].filter(Boolean).join(" · ");
  return (
    <article className="ev-card">
      <Link className="ev-card__media" href={href} tabIndex={-1} aria-hidden="true">
        <RemoteImg src={eventCover(e).src} width={382} height={200} sizes="(max-width: 600px) 100vw, 382px" />
      </Link>
      <div className="ev-card__body">
        <time className="ev-card__date" dateTime={e.startsAt} suppressHydrationWarning>
          {e.allDay ? dayOnlyLabel(e) : whenText(e.startsAt, e.timezone)}
        </time>
        <h3 className="ev-card__title">
          <Link href={href}>{e.title}</Link>
        </h3>
        <span className="ev-card__meta">
          {place}
          {e.distanceKm != null && ` · ${e.distanceKm} km`}
        </span>
        <span className="ev-card__meta">
          {priceText(e)}
          {people && ` · ${people}`}
        </span>
        <span className="ev-badges">
          {e.isAdult && <span className="mdp-badge mdp-adult">18+</span>}
          {e.status === "CANCELED" && <span className="mdp-badge ev-canceled">Canceled</span>}
          {e.status === "PENDING_REVIEW" && <span className="mdp-badge">In review</span>}
          {e.visibility !== "PUBLIC" && <span className="mdp-badge">{e.visibility === "PRIVATE" ? "Private" : "Unlisted"}</span>}
          {e.myRsvp && ["WAITLIST", "PENDING_APPROVAL"].includes(e.myRsvp) && <span className="mdp-badge ev-mine">{rsvpLabel(e.myRsvp)}</span>}
          {e.source.kind !== "user" && (
            <span className="mdp-badge" title={e.source.label}>
              Imported
            </span>
          )}
        </span>
      </div>
      <div className="ev-card__actions">
        <InterestedButton e={e} signedIn={member} wide />
        <Link className="ev-card__round" href={`/go-together/event/${e.id}`} aria-label={`Go with someone to ${e.title}`} title="Go with someone">
          <Handshake size={18} aria-hidden />
        </Link>
        <ShareButton path={`/events/${e.slug}`} title={e.title} label="Share" iconOnly className="ev-card__round" />
      </div>
    </article>
  );
}

export const rsvpLabel = (s: string) =>
  ({ GOING: "Going", INTERESTED: "Interested", WAITLIST: "Waitlisted", PENDING_APPROVAL: "Awaiting approval", DECLINED: "Declined", CANCELED: "Canceled" })[s] ?? s;

type Feedback = { ok?: string; err?: string; link?: { href: string; label: string } };
/** What the event page says after an RSVP, and where the person finds it again. */
export function rsvpFeedback(status: string | null): Feedback {
  const plans = { href: "/events/tickets", label: "Open Your events" };
  if (status === "GOING") return { ok: "You're going. Your entry code is in Your events.", link: plans };
  if (status === "INTERESTED") return { ok: "Saved as Interested. You'll find it in Your events.", link: plans };
  if (!status) return { ok: "Your RSVP was removed." };
  return { ok: `Saved: ${rsvpLabel(status)}.`, link: plans };
}

export function VenueCard({ v, selected, onSelect, href }: { v: VenueItemT; selected?: boolean; onSelect?: () => void; href?: string }) {
  return (
    <article className={"vn-card" + (selected ? " vn-selected" : "")} onMouseEnter={onSelect}>
      <div className="vn-thumb">
        <RemoteImg src={venueCover(v).src} width={80} height={80} sizes="80px" />
      </div>
      <div className="vn-card-body">
        <Link href={href ?? `/venues/${v.slug}`}>
          <strong>{v.name}</strong>
        </Link>
        <span className="mdp-muted">
          {venueCategoryLabel(v.category)}
          {v.priceLevel ? ` · ${"€".repeat(v.priceLevel)}` : ""}
          {v.neighborhood ? ` · ${v.neighborhood}` : ""}
          {v.distanceKm != null ? ` · ${v.distanceKm} km` : ""}
        </span>
        <span className="ev-line">
          {v.ratingCount > 0 ? (
            <>
              <Star size={14} aria-hidden className="vn-star" /> {v.ratingAvg.toFixed(1)} <span className="mdp-muted">({v.ratingCount})</span>
            </>
          ) : (
            <span className="mdp-muted">No reviews yet</span>
          )}
          <OpenBadge open={v.openNow} />
          {v.adultOnly && <span className="mdp-badge mdp-adult">18+</span>}
        </span>
        {v.address && <address className="mdp-muted">{v.address}</address>}
      </div>
    </article>
  );
}

export function OpenBadge({ open }: { open: boolean | null }) {
  if (open === null) return <span className="mdp-badge">Hours unknown</span>;
  return <span className={"mdp-badge " + (open ? "vn-open" : "vn-closed")}>{open ? "Open now" : "Closed now"}</span>;
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="ev-loading">
      {[0, 1, 2].map((i) => (
        <div key={i} className="ev-loading-card">
          <Skeleton height={140} style={{ borderRadius: 0 }} />
          <Skeleton width="40%" height={11} />
          <Skeleton width="85%" height={15} />
          <Skeleton width="60%" height={11} />
        </div>
      ))}
    </div>
  );
}
export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="mdp-error" role="alert">
      <span>{error}</span>
      {retry && (
        <Button size="sm" variant="secondary" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function Empty({ title, children, art = "calendar" }: { title: string; children?: React.ReactNode; art?: EmptyArtName }) {
  return (
    <div className="ui-card">
      <EmptyState art={art} title={title} />
      {children && <div className="ev-empty-body">{children}</div>}
    </div>
  );
}

export function NeedSignIn({ what }: { what: string }) {
  return (
    <section className="ui-card">
      <EmptyState art="lock" title="Sign in required" action={{ label: "Sign in", href: "/login" }}>
        Please sign in to {what}.
      </EmptyState>
    </section>
  );
}

export function Avatar({ p, size = 32 }: { p: Pick<Person, "name" | "avatarId">; size?: number }) {
  return p.avatarId ? (
    <img className="ev-avatar" src={`/api/media/${p.avatarId}`} alt="" width={size} height={size} />
  ) : (
    <span className="ev-avatar" style={{ width: size, height: size }} aria-hidden>
      {p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function QrCode({ text, size = 220, label }: { text: string; size?: number; label: string }) {
  const svg = useMemo(() => {
    try {
      return qrSvgPath(encodeQr(text));
    } catch {
      return null;
    }
  }, [text]);
  if (!svg) return <code className="ev-code-big">{text}</code>;
  return (
    <svg className="ev-qr" role="img" aria-label={label} width={size} height={size} viewBox={svg.viewBox} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={svg.d} fill="#000" />
    </svg>
  );
}

/** Small form status line. */
export function Status({ msg }: { msg: Feedback }) {
  if (msg.err)
    return (
      <p className="mdp-error" role="alert">
        {msg.err}
      </p>
    );
  if (msg.ok)
    return (
      <p className="ev-ok" role="status">
        {msg.ok}
        {msg.link && (
          <>
            {" "}
            <Link href={msg.link.href}>{msg.link.label}</Link>
          </>
        )}
      </p>
    );
  return null;
}
