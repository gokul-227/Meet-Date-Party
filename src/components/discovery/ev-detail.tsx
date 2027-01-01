"use client";
import { celebrate } from "@/lib/celebrate";
import "@/app/detail-pages.css";
import "@/app/event-journey.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, CalendarPlus, CircleCheck, ExternalLink, Flag, Globe2, Ticket, Users, Handshake, Settings, ScanLine, Repeat, ShieldAlert, MapPin, Star } from "lucide-react";
import { LazyMap } from "./lazy-map";
import { api } from "@/lib/client";
import { SaveButton } from "./soc-ui";
import { ReportButton } from "@/components/safety/report-or-block";
import { ShareButton } from "@/components/share/share-button";
import { AuthGate, GATE_REPLAYED_EVENT, GateButton, JoinCard, SignupTeaser, useGateReplayed, useGateToast } from "@/components/auth-gate";
import { peekIntent, readIntentParam, stripIntentParam, toastForReplay } from "@/lib/auth-gate/intent";
import { usePrefetched, usePrefetchSearch } from "./prefetch";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import { coverAlt, eventCover, wideCover, type ImageCredit } from "@/lib/media/covers";
import type { ModuleProps } from "./router";
import { thingsToDoHref, topicForCategory } from "@/lib/things-to-do";
import { setPageCity } from "./shell-widgets";
import { Avatar, EventCard, Loading, QrCode, Status, categoryLabel, eventTime, fmtDate, relativeDay, genreLabel, priceText, rsvpFeedback, rsvpLabel, useAdultPref, type EventCardT, type Person } from "./ev-common";

type Detail = EventCardT & {
  imageCredit?: ImageCredit | null;
  description: string;
  /** Facts-only summary from the server when the listing has no description. */
  autoDescription?: string;
  similarInCity?: EventCardT[];
  tags: string[];
  capacity: number | null;
  waitlistEnabled: boolean;
  requireApproval: boolean;
  ticketUrl: string;
  externalUrl: string;
  attribution: string;
  recurrenceText: string;
  skipped?: string[];
  lat: number | null;
  lng: number | null;
  venue: { slug: string; name: string; address: string; lat: number; lng: number; category: string } | null;
  organizer: { slug: string; name: string; verified: boolean; bio: string; website: string } | null;
  counts: { going: number; interested: number; waitlist: number };
  lookingForCompanyCount: number;
  goTogetherHref: string;
  attendees: (Person & { status: string; hasPage: boolean })[];
  myRsvp: { status: string; showAttendance: boolean; lookingForCompany: boolean; ticketCode: string | null; checkedInAt: string | null } | null;
  canManage: boolean;
  canRsvp: boolean;
  viaInvite: boolean;
};

export function EventDetail({ slug, me }: ModuleProps & { slug: string }) {
  const [adult, setAdult] = useAdultPref(!!me);
  const [invite, setInvite] = useState<string | null>(null);
  const search = usePrefetchSearch();
  const urlAdult = new URLSearchParams(search).get("adult") === "1";
  // Server-prefetched detail (and same-venue events) for the first render; see prefetch.tsx.
  const firstPath = `events/${encodeURIComponent(slug)}${urlAdult ? "?adult=1" : ""}`;
  const seed = usePrefetched<Detail>(firstPath);
  const seedRelated = usePrefetched<{ items: EventCardT[] }>(seed?.venue ? `events?venue=${seed.venue.slug}&limit=5` : null);
  const seeded = useRef(seed ? firstPath : null);
  const [relatedState, setRelatedState] = useState<"loading" | "ready" | "error">(seedRelated ? "ready" : seed?.venue ? "error" : "loading");
  const [e, setE] = useState<Detail | null>(seed ?? null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(!seed),
    [tick, setTick] = useState(0),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState<ReturnType<typeof rsvpFeedback>>({}),
    [related, setRelated] = useState<EventCardT[]>(() => (seed && seedRelated ? seedRelated.items.filter((x) => x.id !== seed.id).slice(0, 4) : []));

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
    setInvite(p.get("invite"));
  }, []);
  const qs = () => {
    const p = new URLSearchParams();
    if (invite) p.set("invite", invite);
    if (adult || urlAdult) p.set("adult", "1");
    return p.toString() ? "?" + p : "";
  };
  useEffect(() => {
    const path = `events/${encodeURIComponent(slug)}${qs()}`;
    if (seeded.current === path && tick === 0) {
      seeded.current = null;
      return;
    }
    let live = true;
    setLoading(true);
    setError("");
    api<Detail>(path)
      .then((d) => {
        if (!live) return;
        setE(d);
        if (d.venue) {
          setRelatedState("loading");
          api<{ items: EventCardT[] }>(`events?venue=${d.venue.slug}&limit=5`)
            .then((r) => {
              if (!live) return;
              setRelated(r.items.filter((x) => x.id !== d.id).slice(0, 4));
              setRelatedState("ready");
            })
            .catch(() => live && setRelatedState("error"));
        }
      })
      .catch((x) => live && setError((x as Error).message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, invite, adult, urlAdult, tick]);

  // Signed out -> signed in via the gate: the RSVP was repeated, so reload this event's state.
  const showToast = useGateToast();
  const intentApplied = useRef(false);
  useGateReplayed((path) => {
    if (path.startsWith("events/")) setTick((t) => t + 1);
  });
  // URL fallback if sessionStorage did not survive the sign-up redirects (?intent=going|interested|save).
  // A link can carry this param, so it is never applied on its own: the signed-in visitor confirms with one tap.
  const [urlIntent, setUrlIntent] = useState<"going" | "interested" | "save" | null>(null);
  useEffect(() => {
    if (!me || !e || intentApplied.current) return;
    const found = readIntentParam(window.location.search);
    if (!found) return;
    intentApplied.current = true;
    try {
      const cur = window.location.pathname + window.location.search + window.location.hash;
      const clean = stripIntentParam(cur);
      if (clean !== cur) window.history.replaceState(window.history.state, "", clean);
    } catch {
      /* ignore */
    }
    // The gate provider already replays a stored intent for this page; do not offer it twice.
    const pending = peekIntent();
    if (pending && pending.returnTo.split(/[?#]/)[0] === window.location.pathname) return;
    const isPast = new Date(e.endsAt ?? new Date(new Date(e.startsAt).getTime() + 6 * 3600000)) < new Date();
    if (found !== "save" && (e.status === "CANCELED" || isPast || !e.canRsvp)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from the URL once signed in
    setUrlIntent(found);
  }, [me, e]);
  const applyUrlIntent = () => {
    if (!e || !urlIntent) return;
    const chosen = urlIntent;
    setUrlIntent(null);
    if (chosen === "save") {
      api<{ saved: boolean }>("saved/toggle", { targetType: "EVENT", targetId: e.id, saved: true })
        .then((res) => {
          window.dispatchEvent(new CustomEvent(GATE_REPLAYED_EVENT, { detail: { path: "saved/toggle" }, cancelable: true }));
          const text = toastForReplay({ action: "save", title: "save", payload: { kind: "api", path: "saved/toggle", body: { saved: true } } }, res);
          showToast(text);
          setMsg({ ok: text });
        })
        .catch((x) => setMsg({ err: (x as Error).message }));
      return;
    }
    const status = chosen === "going" ? "GOING" : "INTERESTED";
    const body = { status, ...(invite ? { invite } : {}) };
    api<{ status: string | null }>(`events/${e.id}/rsvp`, body)
      .then((res) => {
        const text = toastForReplay({ action: chosen, title: chosen, payload: { kind: "api", path: `events/${e.id}/rsvp`, body } }, res);
        showToast(text);
        setMsg({ ok: text });
        setTick((t) => t + 1);
      })
      .catch((x) => setMsg({ err: (x as Error).message }));
  };
  // LIVE-011: the header city chip names this event's city while the page is open.
  const eventCity = e?.city?.name ?? null;
  useEffect(() => {
    setPageCity(eventCity);
    return () => setPageCity(null);
  }, [eventCity]);
  const rsvp = async (status: "GOING" | "INTERESTED" | "NONE", flags: { showAttendance?: boolean; lookingForCompany?: boolean } = {}) => {
    if (!e) return;
    setBusy(true);
    setMsg({});
    try {
      const r = await api<{ status: string | null }>(`events/${e.id}/rsvp`, { status, ...flags, ...(invite ? { invite } : {}) });
      setMsg(rsvpFeedback(r.status));
      if (r.status === "GOING") celebrate(document.activeElement);
      setTick((t) => t + 1);
    } catch (x) {
      setMsg({ err: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (loading && !e) return <Loading label="Loading event" />;
  if (error && !e) {
    const gated = /18\+/.test(error);
    return (
      <section className="mdp-card mdp-empty">
        <h1>{gated ? "18+ event" : "Event unavailable"}</h1>
        <p>{error}</p>
        {gated && me && (
          <button className="mdp-btn mdp-primary" onClick={() => setAdult(true)}>
            <ShieldAlert size={16} aria-hidden /> I am 18+, show this event
          </button>
        )}
        {gated && !me && <GateButton action="other" title="Sign up to see 18+ events">Sign up to view</GateButton>}
        {!gated && <p className="mdp-muted">Private events are only visible to invited guests. Ask the host for an invite link.</p>}
        <Link className="mdp-btn" href="/events">
          Back to events
        </Link>
      </section>
    );
  }
  if (!e) return null;
  const my = e.myRsvp;
  const past = new Date(e.endsAt ?? new Date(new Date(e.startsAt).getTime() + 6 * 3600000)) < new Date();
  const full = e.capacity !== null && e.counts.going >= e.capacity;
  const where = e.venue?.name || e.venueName;
  const target = where ? `${e.title} at ${where}` : e.title;
  const rsvpPayload = (status: "GOING" | "INTERESTED") => ({ kind: "api" as const, path: `events/${e.id}/rsvp`, body: { status, ...(invite ? { invite } : {}) } });
  const showTicketFirst = Boolean(my || e.ticketUrl);
  const icsHref = `/api/events/${e.id}/ics${qs()}`;
  const goingLabel =
    my?.status === "GOING" ? "Going" : my?.status === "WAITLIST" ? "On the waitlist" : my?.status === "PENDING_APPROVAL" ? "Request sent" : e.requireApproval ? "Request to join" : full ? (e.waitlistEnabled ? "Join waitlist" : "Sold out") : "Going";
  const place = where || e.address || e.city?.name || "Venue to be announced";
  const responded = e.counts.going + e.counts.interested;
  /** They have said yes, maybe or are waiting: the card below the picture says what to do next. */
  const answered = Boolean(me && !past && e.status !== "CANCELED" && my && my.status !== "DECLINED");
  const goWith = (
    <AuthGate action="go-together" target={target} title={`Sign up to find people to go to ${e.title} with`} payload={{ kind: "nav", href: `/go-together/event/${e.id}` }}>
      <Link className="mdp-btn ev-gowith" href={`/go-together/event/${e.id}`}>
        <Handshake size={18} aria-hidden /> Go with someone
      </Link>
    </AuthGate>
  );
  return (
    <article className={`mdp-detail ev-detail evj${answered ? " evj--yes" : ""}`}>
      <header className="mdp-head ev-head evj-hero">
        <div className="mdp-cover">
          <RemoteImg src={wideCover(eventCover(e).src)} alt={coverAlt(eventCover(e), e.title)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai={eventCover(e).ai} credit={e.imageCredit} />
        </div>
        <nav className="ev-crumbs evj-crumbs" aria-label="Breadcrumb">
          <Link href="/events">‹ Events</Link>
          {e.city && <Link href={thingsToDoHref(e.city.slug)}>{e.city.name}</Link>}
          {e.city && topicForCategory(e.category) && (
            <Link className="evj-wide" href={thingsToDoHref(e.city.slug, topicForCategory(e.category)!.slug)}>
              More {topicForCategory(e.category)!.label.toLowerCase()}
            </Link>
          )}
        </nav>
        <div className="mdp-event-body">
          <div className="ev-head__title" id={showTicketFirst ? undefined : "tickets"}>
            <div className="ev-head__text">
              <p className="ev-head__when">
                {relativeDay(e.startsAt, e.timezone) && (
                  <span className="ev-when-rel" suppressHydrationWarning>
                    {relativeDay(e.startsAt, e.timezone)}
                  </span>
                )}
                <time dateTime={e.startsAt}>{fmtDate(e.startsAt, e.timezone, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</time>
                {!e.allDay && " at "}
                <span className="ev-when-time">
                  {eventTime(e)}
                  {!e.allDay && e.endsAt && (
                    <>
                      {" – "}
                      <time dateTime={e.endsAt}>{fmtDate(e.endsAt, e.timezone, { hour: "2-digit", minute: "2-digit" })}</time>
                    </>
                  )}
                </span>
                <span className="ev-head__tz"> ({e.timezone})</span>
              </p>
              <h1>{e.title}</h1>
              <p className="ev-head__place">
                {e.venue ? <Link href={`/venues/${e.venue.slug}`}>{place}</Link> : place}
                {e.organizer && (
                  <>
                    {" · "}Hosted by <Link href={`/organizers/${e.organizer.slug}`}>{e.organizer.name}</Link>
                  </>
                )}
              </p>
              {e.recurrenceText && (
                <p className="ev-recur">
                  <Repeat size={14} aria-hidden /> {e.recurrenceText}
                  {!!e.skipped?.length && <span> · Skipped dates ({e.timezone}) — {e.skipped.join(", ")}</span>}
                </p>
              )}
              <p className="ev-badges">
                <span className="mdp-badge">{categoryLabel(e.category)}</span>
                {e.isAdult && <span className="mdp-badge mdp-adult">18+</span>}
                {e.visibility !== "PUBLIC" && <span className="mdp-badge">{e.visibility === "PRIVATE" ? "Private event" : "Unlisted event"}</span>}
                {e.status === "CANCELED" && <span className="mdp-badge ev-canceled">Canceled</span>}
                {e.status === "PENDING_REVIEW" && <span className="mdp-badge">Awaiting review: only you and administrators can see it</span>}
              </p>
            </div>
          </div>
          <div className="ev-head__bar">
            {e.status === "CANCELED" ? (
              <p className="mdp-error">This event was canceled.</p>
            ) : past ? (
              <p className="mdp-muted">This event has ended.</p>
            ) : !me ? (
              <div className="mdp-actions">
                <GateButton action="interested" target={target} payload={rsvpPayload("INTERESTED")} className="mdp-btn">
                  <Star size={18} aria-hidden /> Interested
                </GateButton>
                <GateButton action="rsvp" target={target} payload={rsvpPayload("GOING")} className="mdp-btn mdp-primary">
                  <CircleCheck size={18} aria-hidden /> {e.requireApproval ? "Request to join" : "Going"}
                </GateButton>
                {goWith}
              </div>
            ) : !e.canRsvp ? (
              <div className="mdp-actions">
                <p className="mdp-muted">RSVPs are not open for this event.</p>
                {goWith}
              </div>
            ) : (
              <div className="mdp-actions">
                {(!my || my.status === "INTERESTED") && <button className="mdp-btn" aria-pressed={my?.status === "INTERESTED"} disabled={busy || (!!my && my.status !== "INTERESTED")} onClick={() => rsvp(my?.status === "INTERESTED" ? "NONE" : "INTERESTED")}>
                  <Star size={18} aria-hidden fill={my?.status === "INTERESTED" ? "currentColor" : "none"} /> Interested
                </button>}
                <button className="mdp-btn mdp-primary" aria-pressed={my?.status === "GOING"} disabled={busy || my?.status === "GOING" || my?.status === "PENDING_APPROVAL" || my?.status === "WAITLIST"} onClick={() => rsvp("GOING")}>
                  <CircleCheck size={18} aria-hidden /> {goingLabel}
                </button>
                {!answered && goWith}
                {my && my.status !== "DECLINED" && my.status !== "INTERESTED" && (
                  <button className="mdp-btn" disabled={busy} onClick={() => rsvp("NONE")}>
                    Cancel RSVP
                  </button>
                )}
              </div>
            )}
            {my?.status === "DECLINED" && <p className="mdp-muted">The organizer declined your request.</p>}
            <div className="mdp-actions ev-head__more">
              <ShareButton
                className="mdp-btn"
                path={`/events/${e.slug}`}
                title={e.title}
                text={`Want to go to ${e.title} with me? ${fmtDate(e.startsAt, e.timezone)}`}
                label={me ? "Invite" : "Share"}
                heading={me ? "Invite friends" : "Share"}
                note={
                  e.visibility === "PRIVATE"
                    ? `This event is private: only invited guests can open this link.${e.canManage ? " Use the invite link under Manage to let people in." : ""}`
                    : undefined
                }
              />
              {!answered && (
                <a className="mdp-btn" href={icsHref} download>
                  <CalendarPlus size={16} aria-hidden /> Add to calendar
                </a>
              )}
              <SaveButton targetType="EVENT" targetId={e.id} name={target} />
              {me && !e.canManage && <ReportButton targetType="EVENT" targetId={e.id} />}
              {e.canManage && (
                <>
                  <Link className="mdp-btn" href={`/events/${e.slug}/manage`}>
                    <Settings size={16} aria-hidden /> Manage
                  </Link>
                  <Link className="mdp-btn" href={`/events/${e.slug}/check-in`}>
                    <ScanLine size={16} aria-hidden /> Check-in
                  </Link>
                </>
              )}
            </div>
          </div>
          {urlIntent && (
            <div className="ev-intent-confirm" role="group" aria-label="Finish what you started">
              <p>{urlIntent === "save" ? "Save this event?" : urlIntent === "going" ? "Are you going to this event?" : "Mark this event as interested?"}</p>
              <div className="mdp-actions">
                <button type="button" className="mdp-btn mdp-primary" onClick={applyUrlIntent}>
                  {urlIntent === "save" ? "Save event" : urlIntent === "going" ? "Yes, I'm going" : "I'm interested"}
                </button>
                <button type="button" className="mdp-btn" onClick={() => setUrlIntent(null)}>
                  Not now
                </button>
              </div>
            </div>
          )}
          <Status msg={answered ? { err: msg.err } : msg} />
        </div>
      </header>
      {answered && my && (
        <section className="evj-next" aria-labelledby="next-h">
          <h2 id="next-h">{my.status === "GOING" ? "You’re going. What next?" : my.status === "INTERESTED" ? "Saved as interested. Going with someone is more fun." : rsvpLabel(my.status)}</h2>
          <ul>
            <li>
              <Link href={`/go-together/event/${e.id}`}>
                <Handshake size={24} aria-hidden />
                <b>Find company</b>
                <small>{e.lookingForCompanyCount > 0 ? `${e.lookingForCompanyCount} looking` : "Start a group"}</small>
              </Link>
            </li>
            <li>
              <a href={icsHref} download>
                <CalendarPlus size={24} aria-hidden />
                <b>Put it in my calendar</b>
                <small>{fmtDate(e.startsAt, e.timezone)}</small>
              </a>
            </li>
            {my.ticketCode ? (
              <li>
                <a href="#tickets">
                  <Ticket size={24} aria-hidden />
                  <b>Show my ticket</b>
                  <small>{my.ticketCode}</small>
                </a>
              </li>
            ) : e.ticketUrl ? (
              <li>
                <a href={e.ticketUrl} target="_blank" rel="noopener noreferrer nofollow">
                  <Ticket size={24} aria-hidden />
                  <b>Get a ticket</b>
                  <small>{hostOf(e.ticketUrl)}</small>
                </a>
              </li>
            ) : null}
          </ul>
        </section>
      )}

      <div className="mdp-columns">
        <div className="mdp-stack ev-detail-main">
          <section className="mdp-card ev-about" aria-labelledby="details-h">
            <h2 id="details-h">Details</h2>
            <ul className="ev-facts">
              <li>
                <Users size={20} aria-hidden />
                <span>{responded > 0 ? `${responded} ${responded === 1 ? "person" : "people"} responded` : "Be the first to respond"}</span>
              </li>
              {e.organizer && (
                <li>
                  <Flag size={20} aria-hidden />
                  <span>
                    Event by <Link href={`/organizers/${e.organizer.slug}`}>{e.organizer.name}</Link>
                  </span>
                </li>
              )}
              <li>
                <MapPin size={20} aria-hidden />
                <span>
                  {e.venue ? <Link href={`/venues/${e.venue.slug}`}>{place}</Link> : place}
                  {e.city?.name && place !== e.city.name ? `, ${e.city.name}` : ""}
                </span>
              </li>
              <li>
                <CalendarDays size={20} aria-hidden />
                <span>Starts {fmtDate(e.startsAt, e.timezone)}</span>
              </li>
              <li>
                <Ticket size={20} aria-hidden />
                <span>{priceText(e)}</span>
              </li>
              <li>
                <Globe2 size={20} aria-hidden />
                <span>{e.visibility === "PRIVATE" ? "Private · only invited guests" : e.visibility === "UNLISTED" ? "Unlisted · anyone with the link" : "Public · anyone on or off Meet-Date-Party"}</span>
              </li>
            </ul>
            {e.genres.length > 0 && (
              <p className="mdp-chips">
                {e.genres.map((g) => (
                  <Link key={g} className="mdp-chip" href={`/events?genre=${g}`}>
                    {genreLabel(g)}
                  </Link>
                ))}
              </p>
            )}
            {e.description ? <div className="ev-desc">{e.description}</div> : e.autoDescription ? <p className="ev-desc">{e.autoDescription}</p> : <p className="mdp-muted">No description provided.</p>}
            {e.tags.length > 0 && <p className="mdp-muted">Tags: {e.tags.join(", ")}</p>}
            {e.requireApproval && <p className="mdp-muted">The host approves each guest.</p>}
            {e.isAdult && <p className="mdp-muted">Minimum age: 18.</p>}
            {e.externalUrl && (
              <p>
                <a href={e.externalUrl} target="_blank" rel="noopener noreferrer nofollow">
                  Original listing <ExternalLink size={12} aria-hidden />
                </a>
              </p>
            )}
            <p className="mdp-attribution">{e.source.label}{e.attribution && ` · Source: ${e.attribution}`}</p>
          </section>

          {/* Going together is the product's promise: always visible on the event, never behind a tab. */}
          <section className="mdp-card ev-gt" aria-labelledby="gt-h">
            <h2 id="gt-h">
              <Handshake size={20} aria-hidden /> Go with someone
            </h2>
            <p>
              {e.lookingForCompanyCount > 0 ? (
                <>
                  <b>{e.lookingForCompanyCount}</b> {e.lookingForCompanyCount === 1 ? "person wants" : "people want"} company for this event.
                </>
              ) : (
                <>Nobody has asked for company yet. Start a group and others can join you.</>
              )}{" "}
              Only people who opt in are shown, and never their location.
            </p>
            <div className="mdp-actions">
              <AuthGate action="go-together" target={target} title={`Sign up to find people to go to ${e.title} with`} payload={{ kind: "nav", href: `/go-together/event/${e.id}` }}>
                <Link className="mdp-btn mdp-primary" href={`/go-together/event/${e.id}`}>
                  Find people to go with
                </Link>
              </AuthGate>
              <AuthGate action="go-together" title={`Sign up to start an outing to ${e.title}`} payload={{ kind: "nav", href: `/go-together/new?event=${e.id}` }}>
                <Link className="mdp-btn" href={`/go-together/new?event=${e.id}`}>
                  Start an outing
                </Link>
              </AuthGate>
            </div>
          </section>

          <section className="mdp-card" id={showTicketFirst ? "tickets" : undefined} aria-labelledby="tickets-h">
            <h2 id="tickets-h">
              <Ticket size={18} aria-hidden /> Tickets & RSVP
            </h2>
            <p className="ev-price">
              <b>{priceText(e)}</b>
              {e.capacity !== null && (
                <span className="mdp-muted">
                  {" "}
                  · {Math.max(0, e.capacity - e.counts.going)} of {e.capacity} spots left
                  {e.counts.waitlist ? ` · ${e.counts.waitlist} on the waitlist` : ""}
                </span>
              )}
            </p>
            {e.ticketUrl && (
              <p>
                <a className="mdp-btn mdp-primary" href={e.ticketUrl} target="_blank" rel="noopener noreferrer nofollow">
                  Get tickets on {hostOf(e.ticketUrl)} <ExternalLink size={14} aria-hidden />
                </a>
                <br />
                <small className="mdp-muted">Tickets are sold by the external provider. Meet-Date-Party does not take payment for this event. A ticket doesn&apos;t guarantee entry: door policies apply.</small>
              </p>
            )}
            {e.status !== "CANCELED" && !past && me && e.canRsvp && (
              <>
                {my && my.status !== "DECLINED" && (
                  <fieldset className="ev-flags" disabled={busy}>
                    <legend className="mdp-muted">Your privacy (both off by default)</legend>
                    <label className="ev-check">
                      <input name="showAttendance" type="checkbox" checked={my.showAttendance} onChange={(x) => rsvp(my.status === "INTERESTED" ? "INTERESTED" : "GOING", { showAttendance: x.target.checked })} /> Show me in the public attendee list
                    </label>
                    <label className="ev-check">
                      <input name="lookingForCompany" type="checkbox" checked={my.lookingForCompany} onChange={(x) => rsvp(my.status === "INTERESTED" ? "INTERESTED" : "GOING", { lookingForCompany: x.target.checked })} /> I&apos;m looking for company (counted anonymously)
                    </label>
                  </fieldset>
                )}
                {my?.ticketCode && (
                  <div className="ev-ticket">
                    <QrCode text={my.ticketCode} size={168} label={`Ticket QR code ${my.ticketCode}`} />
                    <div>
                      <strong>Your ticket</strong>
                      <code className="ev-code">{my.ticketCode}</code>
                      <small className="mdp-muted">{my.checkedInAt ? `Checked in ${fmtDate(my.checkedInAt)}` : "Show this code at the door."}</small>
                      <Link href="/events/tickets">All my tickets</Link>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
          {e.artists.length > 0 && (
            <section className="mdp-card" aria-labelledby="lineup-h">
              <h2 id="lineup-h">Line-up</h2>
              <ul className="ev-lineup-list">
                {e.artists.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/artists/${a.slug}`}>{a.name}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {e.venue && (
            <section className="ev-detail-more" aria-labelledby="rel-h">
              <h2 id="rel-h">More at {e.venue.name}</h2>
              {relatedState === "loading" ? <Loading label="Loading events" />
                : relatedState === "error" ? <p role="alert">Could not load other events at this venue.</p>
                : related.length === 0 ? <p className="mdp-muted">No other events listed here.</p>
                : <div className="mdp-grid">
                    {related.map((r) => <EventCard key={r.id} e={r} />)}
                  </div>}
            </section>
          )}

          {e.similarInCity && e.similarInCity.length > 0 && e.city && (
            <section className="ev-detail-more" aria-labelledby="sim-h">
              <h2 id="sim-h">
                More {categoryLabel(e.category).toLowerCase()} in {e.city.name}
              </h2>
              <div className="mdp-grid">
                {e.similarInCity.map((r) => (
                  <EventCard key={r.id} e={r} />
                ))}
              </div>
              <p>
                <Link className="mdp-btn" href={`/events?city=${e.city.slug}`}>All events in {e.city.name}</Link>
              </p>
            </section>
          )}
        </div>

        <aside className="mdp-stack">
          <section className="mdp-card" aria-labelledby="att-h">
            <h2 id="att-h">Guests</h2>
            <div className="ev-guests">
              <span>
                <b>{e.counts.going}</b>
                <small>Going</small>
              </span>
              <span>
                <b>{e.counts.interested}</b>
                <small>Interested</small>
              </span>
              <span>
                <b>{e.lookingForCompanyCount}</b>
                <small>Want company</small>
              </span>
            </div>
            {!me ? (
              <SignupTeaser
                action="attendees"
                title={`Sign up to see who's going to ${e.title}`}
                count={e.counts.going + e.counts.interested}
                noun={["person going or interested", "people going or interested"]}
                cta="Sign up to see who's going"
                emptyText="Be the first to say you're going"
              />
            ) : e.attendees.length ? (
              <ul className="ev-people">
                {e.attendees.map((p) => (
                  <li key={p.id}>
                    <Avatar p={p} /> {p.hasPage ? <Link href={`/${p.username}`}>{p.name}</Link> : <span>{p.name}</span>} <small className="mdp-muted">{rsvpLabel(p.status)}</small>
                  </li>
                ))}
              </ul>
            ) : responded === 0 ? (
              <p className="mdp-muted">Be the first to say you&apos;re going.</p>
            ) : (
              <p className="mdp-muted">Nobody has chosen to show their attendance yet. Attendance is private unless each person opts in.</p>
            )}
          </section>
          <section className="mdp-card ev-where" aria-labelledby="where-h">
            <h2 id="where-h">Getting there</h2>
            {e.lat != null && e.lng != null && <LazyMap lat={e.lat} lng={e.lng} label={`Map showing ${place}`} />}
            {e.venue ? <Link href={`/venues/${e.venue.slug}`}>{e.venue.name}</Link> : <span>{e.venueName || "To be announced"}</span>}
            <address>{e.venue?.address || e.address || e.city?.name}</address>
            {e.lat != null && e.lng != null && (
              <p className="mdp-actions">
                <a className="mdp-btn" href={`https://www.openstreetmap.org/directions?to=${e.lat},${e.lng}`} target="_blank" rel="noreferrer">
                  Directions (OpenStreetMap)
                </a>
                <a className="mdp-btn" href={`geo:${e.lat},${e.lng}`}>
                  Open in maps app
                </a>
              </p>
            )}
          </section>
          <section className="mdp-card" aria-labelledby="host-h">
            <h2 id="host-h">Meet your host</h2>
            {e.organizer ? (
              <>
                <p>
                  <Link href={`/organizers/${e.organizer.slug}`}>
                    <strong>{e.organizer.name}</strong>
                  </Link>
                  {e.organizer.verified && <span className="mdp-badge">Verified</span>}
                </p>
                {e.organizer.bio && <p className="mdp-muted">{e.organizer.bio.slice(0, 240)}</p>}
              </>
            ) : (
              <p className="mdp-muted">Not listed</p>
            )}
          </section>
          {!me && <JoinCard signedIn={false} />}
        </aside>
      </div>

      {!past && e.status !== "CANCELED" && (
        <div className="ev-stickybar" aria-label="Quick actions">
          <span>
            <b>{priceText(e)}</b>
          </span>
          {e.ticketUrl ? (
            <a className="mdp-btn mdp-primary" href={e.ticketUrl} target="_blank" rel="noopener noreferrer nofollow">
              Get tickets
            </a>
          ) : my?.ticketCode ? (
            <a className="mdp-btn mdp-primary" href="#tickets">
              Show my ticket
            </a>
          ) : !me ? (
            <GateButton action="rsvp" target={target} payload={rsvpPayload("GOING")} className="mdp-btn mdp-primary">
              {e.requireApproval ? "Request to join" : "I'm going"}
            </GateButton>
          ) : !e.canRsvp ? (
            <a className="mdp-btn mdp-primary" href="#tickets">
              {my ? rsvpLabel(my.status) : "Tickets"}
            </a>
          ) : (
            <button
              type="button"
              className="mdp-btn mdp-primary"
              aria-pressed={my?.status === "GOING"}
              disabled={busy || my?.status === "GOING" || my?.status === "PENDING_APPROVAL" || my?.status === "WAITLIST"}
              onClick={() => rsvp("GOING")}
            >
              {my?.status === "GOING" ? "You're going" : my?.status === "WAITLIST" ? "On the waitlist" : my?.status === "PENDING_APPROVAL" ? "Request sent" : e.requireApproval ? "Request to join" : full ? (e.waitlistEnabled ? "Join waitlist" : "Sold out") : "I'm going"}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "the provider";
  }
}
