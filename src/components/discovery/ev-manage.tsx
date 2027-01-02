"use client";
// Organizer tools: /events/:slug/manage, /events/:slug/check-in, /organizers/:slug/dashboard.
import { ToolHead } from "@/components/creator/tool-head";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock3, Gauge, ScanLine, Star, UserCheck, Users, X, type LucideIcon } from "lucide-react";
import "./ev-checkin.css";
import { RemoteImg } from "@/components/remote-img";
import { coverAlt, eventCover, wideCover } from "@/lib/media/covers";
import { ShareButton } from "@/components/share/share-button";
import "@/app/detail-pages.css";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import { api } from "@/lib/client";
import type { ModuleProps } from "./router";
import { Avatar, Empty, ErrorBox, Loading, NeedSignIn, Status, fmtDate, rsvpLabel, useApi, type EventCardT, type Person } from "./ev-common";
import { EventForm, formFromEvent, toPayload } from "./ev-form";
import { useConfirm } from "@/components/ui/confirm-dialog";

type ManageData = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  event: any;
  rsvps: { id: string; status: string; checkedInAt: string | null; createdAt: string; user: Person }[];
  invites: { id: string; acceptedAt: string | null; createdAt: string; user: Person }[];
  stats: { counts: Record<string, number>; checkedIn: number; capacity: number | null; fillRate: number | null; daily: Record<string, number> };
};

function DashStats({ items }: { items: [name: string, value: number | string, icon: LucideIcon][] }) {
  return (
    <section className="ev-stats ev-stats--dash" aria-label="Totals">
      {items.map(([name, value, Icon]) => (
        <div className="mdp-card" key={name}>
          <span className="ev-overview-icon" aria-hidden="true">
            <Icon size={20} />
          </span>
          <span>
            <b>{value}</b>
            <small className="mdp-muted">{name}</small>
          </span>
        </div>
      ))}
    </section>
  );
}

export function EventManage({ slug, me }: ModuleProps & { slug: string }) {
  const askConfirm = useConfirm();
  const { data, error, loading, reload } = useApi<ManageData>(me ? `events/${encodeURIComponent(slug)}/manage` : null);
  const [tab, setTab] = useState<"guests" | "invites" | "edit" | "more">("guests");
  const [openedAt] = useState(() => Date.now());
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({}),
    [busy, setBusy] = useState(false),
    [usernames, setUsernames] = useState(""),
    [link, setLink] = useState("");
  if (!me) return <NeedSignIn what="manage events" />;
  if (loading && !data) return <Loading label="Loading event tools" />;
  if (error || !data) return <ErrorBox error={error || "Not available."} retry={reload} />;
  const e = data.event;
  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg({});
    try {
      setMsg({ ok: await fn() });
      reload();
    } catch (x) {
      setMsg({ err: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const c = data.stats.counts;
  const maxDaily = Math.max(1, ...Object.values(data.stats.daily));
  const cover = eventCover(e);
  const canceled = e.status === "CANCELED";
  const waiting = data.rsvps.filter((r) => r.status === "PENDING_APPROVAL"),
    others = data.rsvps.filter((r) => r.status !== "PENDING_APPROVAL");
  const today = Math.abs(new Date(e.startsAt).getTime() - openedAt) < 18 * 3600000;
  const answer = (id: string, yes: boolean) =>
    act(async () => {
      if (yes) return `Approved: ${rsvpLabel((await api<{ status: string }>(`events/${e.id}/rsvps/${id}/approve`, {})).status)}.`;
      await api(`events/${e.id}/rsvps/${id}/decline`, {});
      return "Declined.";
    });
  const share = e.visibility === "PUBLIC" && !canceled && (
    <ShareButton className="mdp-btn mdp-primary" path={`/events/${e.slug}`} title={e.title} text={`${e.title}, ${fmtDate(e.startsAt, e.timezone)}. Are you coming?`} label="Invite friends" />
  );
  return (
    <div className="ev-page mdp-detail evj goj">
      <header className="mdp-head ev-head evj-hero">
        <div className="mdp-cover">
          <RemoteImg src={wideCover(cover.src)} alt={coverAlt(cover, e.title)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
        </div>
        <nav className="evj-crumbs" aria-label="Breadcrumb">
          <Link href="/events/tickets">‹ Your events</Link>
          <Link href={`/events/${e.slug}`}>View page</Link>
        </nav>
        <div className="mdp-event-body">
          <div className="ev-head__title">
            <div>
              <p className="ev-head__when">
                <time dateTime={e.startsAt}>{fmtDate(e.startsAt, e.timezone)}</time>
              </p>
              <h1>{e.title}</h1>
              <p className="ev-badges">
                <span className="mdp-badge">{canceled ? "Canceled" : e.status === "PENDING_REVIEW" ? "Being checked" : "Live"}</span>
                <span className="mdp-badge">{e.visibility === "PUBLIC" ? "Everyone" : e.visibility === "UNLISTED" ? "People with the link" : "Only your guests"}</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      {!canceled && (
        <section className="evj-next goj-next" aria-labelledby="mng-next">
          {waiting.length > 0 ? (
            <>
              <h2 id="mng-next">{waiting.length === 1 ? `${waiting[0].user.name} wants to come` : `${waiting.length} people want to come`}</h2>
              <ul className="goj-asks">
                {waiting.map((r) => (
                  <li key={r.id}>
                    <Avatar p={r.user} size={56} />
                    <b className="soc-grow">{r.user.name}</b>
                    <div className="soc-answer">
                      <button className="mdp-btn mdp-primary" disabled={busy} onClick={() => answer(r.id, true)}>
                        Approve
                      </button>
                      <button className="mdp-btn" disabled={busy} onClick={() => answer(r.id, false)}>
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <h2 id="mng-next">
                {today ? "It’s on. Scan tickets at the door." : (c.GOING ?? 0) === 0 ? "Bring in your first guests." : `${c.GOING} ${c.GOING === 1 ? "guest is" : "guests are"} going. Keep it growing.`}
              </h2>
              <div className="mdp-actions">
                {today && (
                  <Link className="mdp-btn mdp-primary" href={`/events/${e.slug}/check-in`}>
                    <ScanLine size={20} aria-hidden /> Check-in
                  </Link>
                )}
                {share}
                <button type="button" className="mdp-btn" onClick={() => setTab("invites")}>
                  Invite members
                </button>
                {!today && (
                  <Link className="mdp-btn" href={`/events/${e.slug}/check-in`}>
                    Check-in
                  </Link>
                )}
              </div>
            </>
          )}
        </section>
      )}
      <Status msg={msg} />

      <DashStats
        items={[
          ["Going", data.stats.capacity ? `${c.GOING ?? 0} of ${data.stats.capacity}` : (c.GOING ?? 0), Users],
          ["Interested", c.INTERESTED ?? 0, Star],
          ["Checked in", data.stats.checkedIn, ScanLine],
          ...(c.WAITLIST ? ([["Waitlist", c.WAITLIST, Clock3]] as [string, number, LucideIcon][]) : []),
          ...(data.stats.fillRate != null ? ([["Places taken", `${data.stats.fillRate}%`, Gauge]] as [string, string, LucideIcon][]) : []),
        ]}
      />
      <div className="evj-row" role="tablist" aria-label="Event tools">
        {TABS.map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {l}
          </button>
        ))}
      </div>

      {tab === "guests" &&
        (others.length === 0 ? (
          <section className="mdp-card">
            <Empty art="people" title="No guests yet">
              {waiting.length ? <p>Approve the first one above.</p> : <p>Share your event to get the first ones.</p>}
            </Empty>
          </section>
        ) : (
          <section className="mdp-card" aria-label="Guests">
            <ul className="mng-guests">
              {others.map((r) => (
                <li key={r.id}>
                  <Avatar p={r.user} size={56} />
                  <span>
                    <b>{r.user.name}</b>
                    <small>
                      {rsvpLabel(r.status)}
                      {r.checkedInAt && ` · Arrived ${fmtDate(r.checkedInAt)}`}
                    </small>
                  </span>
                  {r.status === "DECLINED" ? (
                    <button className="mdp-btn mdp-primary" disabled={busy} onClick={() => answer(r.id, true)}>
                      Approve
                    </button>
                  ) : (
                    <button className="mdp-btn" disabled={busy} aria-label={`Decline ${r.user.name}`} onClick={() => answer(r.id, false)}>
                      Decline
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}

      {tab === "invites" && (
        <section className="mdp-card">
          <h2>Invite people</h2>
          <form
            className="mdp-form"
            onSubmit={(x) => {
              x.preventDefault();
              act(async () => {
                const r = await api<{ invited: number; notFound: string[] }>(`events/${e.id}/invite`, { usernames: usernames.split(/[\s,]+/).map((u) => u.replace(/^@/, "")).filter(Boolean) });
                setUsernames("");
                return `Invited ${r.invited}.${r.notFound.length ? ` Not found or unavailable: ${r.notFound.join(", ")}.` : ""}`;
              });
            }}
          >
            <label>
              Usernames (comma or space separated)
              <input name="usernames" value={usernames} onChange={(x) => setUsernames(x.target.value)} placeholder="@friend, @colleague" required />
            </label>
            <button className="mdp-btn mdp-primary" disabled={busy}>
              Send invites
            </button>
          </form>
          {e.visibility !== "PUBLIC" ? (
            <>
              <h3>Invite link</h3>
              <p className="mdp-muted">Links are stored hashed, so we can only show a new one. Generating a link disables the previous one.</p>
              <button className="mdp-btn" disabled={busy} onClick={() => act(async () => (setLink(window.location.origin + (await api<{ inviteUrl: string }>(`events/${e.id}/invite-link`, {})).inviteUrl), "New invite link created."))}>
                Generate new invite link
              </button>
              {link && (
                <p>
                  <code className="ev-code">{link}</code>{" "}
                  <button className="mdp-btn" onClick={() => navigator.clipboard.writeText(link).then(() => setMsg({ ok: "Copied." }))}>
                    Copy
                  </button>
                </p>
              )}
            </>
          ) : (
            <p className="mdp-muted">Public events can be shared with their normal link.</p>
          )}
          <h3>Invited ({data.invites.length})</h3>
          <ul className="ev-people">
            {data.invites.map((i) => (
              <li key={i.id}>
                <Avatar p={i.user} size={24} /> {i.user.name} <small className="mdp-muted">@{i.user.username}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "edit" && (
        <section className="mdp-card">
          <h2>Edit event</h2>
          {e.status === "CANCELED" ? (
            <p className="mdp-muted">Canceled events cannot be edited.</p>
          ) : (
            <EventForm
              cityLocked
              initial={formFromEvent(e)}
              submitLabel="Save changes"
              onSubmit={async (v) => {
                const r = await api<{ status: string; inviteUrl: string | null }>(`events/${e.id}/update`, toPayload(v));
                if (r.inviteUrl) setLink(window.location.origin + r.inviteUrl);
                setMsg({ ok: r.status === "PENDING_REVIEW" ? "Saved. The changes need moderator review before the event is visible again." : "Saved." });
                reload();
              }}
            />
          )}
        </section>
      )}
      {tab === "more" && (
        <>
          <section className="mdp-card">
            <h2>RSVPs in the last 14 days</h2>
            <div className="ev-bars" role="img" aria-label={Object.entries(data.stats.daily).map(([d, n]) => `${d}: ${n}`).join(", ")}>
              {Object.entries(data.stats.daily).map(([d, n]) => (
                <span key={d} title={`${d}: ${n}`} style={{ height: `${(n / maxDaily) * 100}%` }} />
              ))}
            </div>
          </section>
          {e.recurrence && e.status !== "CANCELED" && (
            <form className="mdp-card" onSubmit={event => {
              event.preventDefault();
              const date = String(new FormData(event.currentTarget).get("date"));
              void act(async () => {
                await api(`events/${encodeURIComponent(slug)}/skip`, { date });
                return `Skipped ${date} in the series and calendar download.`;
              });
            }}>
              <h2>Skip one occurrence</h2>
              <label>Event date ({e.timezone}) <input type="date" name="date" required /></label>
              <button type="submit" className="mdp-btn" disabled={busy}>Skip date</button>
              {!!e.skipped?.length && <p>Skipped dates — {e.skipped.join(", ")}</p>}
            </form>
          )}
          {e.status !== "CANCELED" && (
            <section className="mdp-card">
              <h2>Cancel event</h2>
              <p className="mdp-muted">Everyone who RSVPed is notified. This cannot be undone.</p>
              <button className="mdp-btn ev-danger" disabled={busy} onClick={async () => (await askConfirm({ title: "Cancel this event?", message: "Everyone who RSVPed is notified. This cannot be undone.", confirmLabel: "Cancel event", cancelLabel: "Keep event", danger: true })) && act(async () => (await api(`events/${e.id}/cancel`, {}), "Event canceled."))}>
                Cancel event
              </button>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const TABS = [
  ["guests", "Guests"],
  ["invites", "Invite"],
  ["edit", "Edit"],
  ["more", "More"],
] as const;

type BarcodeDetectorT = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export function EventCheckIn({ slug, me }: ModuleProps & { slug: string }) {
  const { data, error, loading } = useApi<ManageData>(me ? `events/${encodeURIComponent(slug)}/manage` : null);
  const [code, setCode] = useState(""),
    [arrivedAt, setArrivedAt] = useState<Record<string, string>>({}), // rsvp id -> time, checked in since this page loaded
    [find, setFind] = useState(""),
    [log, setLog] = useState<{ ok: boolean; text: string; at: Date }[]>([]),
    [scanning, setScanning] = useState(false),
    [canScan, setCanScan] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  useEffect(() => setCanScan(typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices), []);
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);
  if (!me) return <NeedSignIn what="check in guests" />;
  if (loading) return <Loading label="Loading" />;
  if (error || !data) return <ErrorBox error={error || "Not available."} />;
  const e = data.event;
  const guests = data.rsvps.filter((r) => r.status === "GOING");
  const inAt = (r: (typeof guests)[number]) => arrivedAt[r.id] ?? r.checkedInAt;
  const going = data.stats.counts.GOING ?? guests.length;
  const checkedIn = guests.filter(inAt).length;
  const shown = guests.filter((r) => r.user.name.toLowerCase().includes(find.trim().toLowerCase()));
  const submit = async (entry: { code: string } | { rsvpId: string }) => {
    if ("code" in entry && !entry.code.trim()) return;
    try {
      const r = await api<{ attendee: Person; ticketCode: string; rsvpId: string; checkedInAt: string }>(`events/${e.id}/check-in`, entry);
      setArrivedAt((m) => ({ ...m, [r.rsvpId]: r.checkedInAt }));
      setLog((l) => [{ ok: true, text: `${r.attendee.name} is in`, at: new Date() }, ...l].slice(0, 30));
    } catch (x) {
      setLog((l) => [{ ok: false, text: (x as Error).message, at: new Date() }, ...l].slice(0, 30));
    }
    if ("code" in entry) setCode("");
  };
  const startScan = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      stream.current = s;
      setScanning(true);
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detector: BarcodeDetectorT = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
      let last = "";
      const loop = async () => {
        if (!stream.current) return;
        try {
          const found = await detector.detect(v);
          const val = found[0]?.rawValue;
          if (val && val !== last) {
            last = val;
            await submit({ code: val });
          }
        } catch {}
        setTimeout(loop, 400);
      };
      loop();
    } catch (x) {
      setLog((l) => [{ ok: false, text: `Camera unavailable: ${(x as Error).message}`, at: new Date() }, ...l]);
    }
  };
  const stopScan = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setScanning(false);
  };
  return (
    <section className="mdp-card ev-checkin">
      <p className="mdp-kicker">Check-in</p>
      <h1>{e.title}</h1>
      <DashStats
        items={[
          ["Checked in", checkedIn, ScanLine],
          ["Still to arrive", Math.max(0, going - checkedIn), Clock3],
          ["Going", going, UserCheck],
        ]}
      />
      <div className="ev-checkin__bar" role="progressbar" aria-label="Guests checked in" aria-valuemin={0} aria-valuemax={going || 1} aria-valuenow={checkedIn} aria-valuetext={`${checkedIn} of ${going}`}>
        <span style={{ width: `${going ? Math.min(100, (checkedIn / going) * 100) : 0}%` }} />
      </div>
      <form
        className="ev-checkin__form"
        onSubmit={(x) => {
          x.preventDefault();
          submit({ code });
        }}
      >
        <input name="code" autoFocus aria-label="Ticket code" placeholder="MDP-XXXX-XXXX-XXXX" value={code} onChange={(x) => setCode(x.target.value)} autoCapitalize="characters" />
        <button className="mdp-btn mdp-primary">Check in</button>
      </form>
      <div className="ev-actions">
        {canScan ? (
          scanning ? (
            <button className="mdp-btn" onClick={stopScan}>
              Stop camera
            </button>
          ) : (
            <button className="mdp-btn" onClick={startScan}>
              Scan QR with camera
            </button>
          )
        ) : (
          <button className="mdp-btn" disabled title="This browser has no built-in QR scanner (BarcodeDetector). Type the code instead.">
            Camera scanning not supported in this browser
          </button>
        )}
      </div>
      <video ref={video} className="ev-video" hidden={!scanning} muted playsInline aria-label="Camera preview" />
      <div aria-live="polite">
        {log[0] && (
          <p className={"ci-last " + (log[0].ok ? "is-ok" : "is-bad")}>
            {log[0].ok ? <UserCheck size={28} aria-hidden="true" /> : <X size={28} aria-hidden="true" />}
            <span>{log[0].text}</span>
            <small>{log[0].at.toLocaleTimeString("en-GB", { hourCycle: "h23" })}</small>
          </p>
        )}
      </div>
      {log.length > 1 && (
        <ul className="ev-log">
          {log.slice(1).map((l, i) => (
            <li key={i} className={l.ok ? "ev-ok" : "mdp-error"}>
              {l.text} <small>{l.at.toLocaleTimeString("en-GB", { hourCycle: "h23" })}</small>
            </li>
          ))}
        </ul>
      )}
      {!log.length && (
        <p className="ev-checkin__hint">
          <ScanLine size={18} aria-hidden="true" /> Guests show the QR code from <b>Your events</b>. Scan it, or type the code printed under it. Each code works once.
        </p>
      )}
      <section className="ci-guests" aria-labelledby="ci-guests-h">
        <div className="ci-guests__head">
          <h2 id="ci-guests-h">Guest list</h2>
          {guests.length > 6 && (
            <input type="search" aria-label="Find a guest by name" placeholder="Find a guest" value={find} onChange={(x) => setFind(x.target.value)} />
          )}
        </div>
        {!guests.length ? (
          <p className="mdp-muted">Nobody has said they are going yet.</p>
        ) : (
          <ul>
            {shown.map((r) => {
              const at = inAt(r);
              return (
                <li key={r.id} className={at ? "is-in" : undefined}>
                  <Avatar p={r.user} size={40} />
                  <b>{r.user.name}</b>
                  {at ? (
                    <small>
                      <UserCheck size={16} aria-hidden="true" /> In at{" "}
                      {new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
                    </small>
                  ) : (
                    <button type="button" className="mdp-btn" onClick={() => submit({ rsvpId: r.id })} aria-label={`Check in ${r.user.name}`}>
                      Check in
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p>
        <Link href={`/events/${e.slug}/manage`}>Back to the manage page</Link>
      </p>
    </section>
  );
}

type Dash = {
  organizer: { slug: string; name: string; bio: string; website: string; verified: boolean };
  events: (EventCardT & { capacity: number | null; stats: Record<string, number> })[];
  totals: Record<string, number>;
};
export function OrganizerDashboard({ slug, me }: ModuleProps & { slug: string }) {
  const { data, error, loading, reload } = useApi<Dash>(me ? `organizers/${encodeURIComponent(slug)}/dashboard` : null);
  const [edit, setEdit] = useState<{ name: string; bio: string; website: string } | null>(null),
    [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  if (!me) return <NeedSignIn what="open the organizer dashboard" />;
  if (loading && !data) return <Loading label="Loading dashboard" />;
  if (error || !data) return <ErrorBox error={error || "Not available."} retry={reload} />;
  return (
    <div className="ev-page">
      <ToolHead
        icon={<Gauge size={24} />}
        title={data.organizer.name}
        sub={`Organizer dashboard · ${data.totals.upcoming} upcoming · ${data.totals.going} going${data.totals.pending ? ` · ${data.totals.pending} to approve` : ""}`}
        action={
          <Link className="mdp-btn mdp-primary" href="/events/new">
            New event
          </Link>
        }
      />
      <nav className="ev-actions od-actions" aria-label="Organizer">
        <Link className="mdp-btn" href={`/organizers/${data.organizer.slug}`}>
          Public page
        </Link>
        <button
          className="mdp-btn"
          aria-expanded={!!edit}
          onClick={() => setEdit(edit ? null : { name: data.organizer.name, bio: data.organizer.bio, website: data.organizer.website })}
        >
          Edit profile
        </button>
        <Link className="mdp-btn" href="/events/import">
          Add many events
        </Link>
      </nav>
      {edit && (
        <form
          className="mdp-card mdp-form"
          onSubmit={async (x) => {
            x.preventDefault();
            try {
              await api(`organizers/${data.organizer.slug}/update`, edit);
              setMsg({ ok: "Saved." });
              setEdit(null);
              reload();
            } catch (y) {
              setMsg({ err: (y as Error).message });
            }
          }}
        >
          <label>
            Name
            <input name="name" required minLength={2} maxLength={100} value={edit.name} onChange={(x) => setEdit({ ...edit, name: x.target.value })} />
          </label>
          <label>
            Bio
            <textarea name="bio" maxLength={2000} value={edit.bio} onChange={(x) => setEdit({ ...edit, bio: x.target.value })} />
          </label>
          <label>
            Website
            <input name="website" type="url" value={edit.website} onChange={(x) => setEdit({ ...edit, website: x.target.value })} />
          </label>
          <button className="mdp-btn mdp-primary">Save</button>
        </form>
      )}
      <Status msg={msg} />
      <section className="mdp-card">
        <h2>Events</h2>
        {data.events.length === 0 ? (
          <Empty art="calendar" title="No events yet">
            <p>
              Events you publish as this organizer appear here. <Link href="/events/new">Create one</Link>.
            </p>
          </Empty>
        ) : (
          <ul className="ev-dash">
            {data.events.map((e) => {
              const going = e.stats.GOING ?? 0;
              return (
                <li key={e.id}>
                  <RemoteImg src={eventCover(e).src} width={112} height={72} sizes="112px" className="ev-dash__img" />
                  <div className="ev-dash__text">
                    <Link href={`/events/${e.slug}`}>{e.title}</Link>
                    <small>
                      <time dateTime={e.startsAt}>{fmtDate(e.startsAt, e.timezone)}</time>
                      {e.status !== "PUBLISHED" && <span className="mdp-badge">{e.status.replace("_", " ").toLowerCase()}</span>}
                    </small>
                    <small>
                      {going} going{e.capacity ? ` of ${e.capacity} places` : ""}
                      {e.stats.WAITLIST ? ` · ${e.stats.WAITLIST} on the waitlist` : ""}
                      {e.stats.PENDING_APPROVAL ? ` · ${e.stats.PENDING_APPROVAL} to approve` : ""}
                      {e.stats.checkedIn ? ` · ${e.stats.checkedIn} checked in` : ""}
                    </small>
                    {!!e.capacity && (
                      <span className="ev-dash__bar" aria-hidden="true">
                        <i style={{ inlineSize: `${Math.min(100, (going / e.capacity) * 100)}%` }} />
                      </span>
                    )}
                  </div>
                  <div className="ev-dash__go">
                    <Link className="mdp-btn" href={`/events/${e.slug}/manage`} aria-label={`Manage ${e.title}`}>
                      Manage
                    </Link>
                    <Link className="mdp-btn" href={`/events/${e.slug}/check-in`} aria-label={`Check-in for ${e.title}`}>
                      Check-in
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <h2 className="od-totals">Totals across your events</h2>
      <DashStats
        items={[
          ["Upcoming events", data.totals.upcoming, CalendarDays],
          ["Going", data.totals.going, Users],
          ["Interested", data.totals.interested, Star],
          ["Waitlist", data.totals.waitlist, Clock3],
          ["Waiting for your approval", data.totals.pending, UserCheck],
          ["Checked in", data.totals.checkedIn, ScanLine],
        ]}
      />
    </div>
  );
}
