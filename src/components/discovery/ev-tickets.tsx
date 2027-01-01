"use client";
// /events/tickets (QR tickets) and /events/calendar (month view of the user's RSVPs).
import { HeadArt } from "@/components/artwork/head-art";
import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import Link from "next/link";
import { CalendarDays, CalendarHeart, Check, ChevronLeft, ChevronRight, QrCode as QrIcon, Ticket, type LucideIcon } from "lucide-react";
import type { ModuleProps } from "./router";
import { DateStamp, Empty, ErrorBox, Loading, NeedSignIn, QrCode, fmtDate, rsvpLabel, useApi, whenText, type EventCardT } from "./ev-common";

type TicketT = { id: string; status: string; ticketCode: string | null; checkedInAt: string | null; event: EventCardT };

/** One figure from the member's own data in the row under the page title. */
function Fact({ tone, icon: Icon, value, label }: { tone: "blue" | "green" | "purple"; icon: LucideIcon; value: string; label: string }) {
  return (
    <div>
      <span className={"ev-overview-icon ev-overview-" + tone} aria-hidden="true"><Icon size={20} /></span>
      <span><b>{value}</b><small>{label}</small></span>
    </div>
  );
}

export function MyTickets({ me }: ModuleProps) {
  const [past, setPast] = useState(false);
  const { data, error, loading, reload } = useApi<TicketT[]>(me ? `tickets${past ? "?past=1" : ""}` : null);
  if (!me) return <NeedSignIn what="see your tickets" />;
  return (
    <div className="ev-page">
      <header className="mdp-page-head">
        <div className="ticket-title"><span className="ticket-title-icon" aria-hidden="true"><Ticket size={21} /></span><div><span className="mdp-kicker">Tickets and plans</span><h1>Your events</h1><p className="mdp-muted">Keep event details and entry codes ready in one place.</p></div></div>
        <div className="ev-tabs ev-tabs-light" role="tablist">
          <button role="tab" aria-selected={!past} onClick={() => setPast(false)}>
            Upcoming
          </button>
          <button role="tab" aria-selected={past} onClick={() => setPast(true)}>
            Past
          </button>
        </div>
        <HeadArt name="plans" priority />
      </header>
      {!!data?.length && (
        <section className="ev-overview" aria-label="Ticket overview">
          <Fact tone="blue" icon={Ticket} value={String(data.length)} label={past ? (data.length === 1 ? "Past ticket" : "Past tickets") : data.length === 1 ? "Upcoming ticket" : "Upcoming tickets"} />
          {!past && <Fact tone="green" icon={CalendarDays} value={whenText(data[0].event.startsAt, data[0].event.timezone)} label={`Next: ${data[0].event.title}`} />}
          {past ? (
            <Fact tone="purple" icon={Check} value={String(data.filter((t) => t.checkedInAt).length)} label="Checked in at the door" />
          ) : (
            <Fact tone="purple" icon={QrIcon} value={String(data.filter((t) => t.ticketCode).length)} label="With an entry code to show at the door" />
          )}
        </section>
      )}
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading label="Loading tickets" />
      ) : !data?.length ? (
        <Empty art="ticket" title={past ? "No past tickets" : "No upcoming tickets"}>
          <p>
            RSVP &quot;Going&quot; to an event and your QR ticket appears here. <Link href="/events">Browse events</Link>.
          </p>
        </Empty>
      ) : (
        <ul className="ev-tickets">
          {data.map((t) => (
            <li key={t.id} className="mdp-card ev-ticket">
              {t.ticketCode ? <QrCode text={t.ticketCode} size={150} label={`QR ticket for ${t.event.title}`} /> : <div className="ev-qr-placeholder">{rsvpLabel(t.status)}</div>}
              <div>
                <Link href={`/events/${t.event.slug}`}>
                  <strong>{t.event.title}</strong>
                </Link>
                <time dateTime={t.event.startsAt}>{fmtDate(t.event.startsAt, t.event.timezone)}</time>
                <span className="mdp-muted">{t.event.venueName || t.event.city?.name}</span>
                {t.ticketCode ? <code className="ev-code">{t.ticketCode}</code> : <span className="mdp-muted">{t.status === "WAITLIST" ? "You'll get a ticket if a spot opens up." : "Waiting for the host to approve."}</span>}
                {t.checkedInAt && <span className="mdp-badge vn-open">Checked in</span>}
                {t.event.status === "CANCELED" && <span className="mdp-badge ev-canceled">Canceled</span>}
                <a href={`/api/events/${t.event.id}/ics`} download>
                  Add to calendar
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
function CalendarSubscription() {
  const { data, error, reload, loading } = useApi<{ active: boolean }>("calendar-feed");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function change(action: "create" | "revoke") {
    setBusy(true);
    setFailure("");
    try {
      const result = await api<{ path?: string }>("calendar-feed/" + action, {});
      setLink(result.path ? new URL(result.path, window.location.origin).href : "");
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <details className="mdp-card">
    <summary>Subscribe in another calendar</summary>
    <p>Anyone with this link can see titles and times of public events marked Going, including cancellations. Adult listings are excluded.</p>
    <p>Copy the link now and add it as a subscription. Replacing or revoking it stops future refreshes. Your calendar may keep earlier copies.</p>
    {error ? <ErrorBox error={error} retry={reload} /> : data && <>
      <button className="mdp-btn" disabled={busy || loading} onClick={() => change("create")}>{data.active ? "Replace link" : "Create link"}</button>
      {data.active && <button className="mdp-btn" disabled={busy || loading} onClick={() => change("revoke")}>Revoke link</button>}
    </>}
    {link && <label>Private calendar link <input readOnly value={link} onFocus={e => e.currentTarget.select()} /></label>}
    {failure && <p role="alert">{failure}</p>}
  </details>;
}

export function EventCalendar({ me }: ModuleProps) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";
  const month = `${ym.y}-${pad(ym.m)}`;
  const { data, error, loading, reload } = useApi<{ items: { status: string; event: EventCardT }[] }>(me ? `events/calendar?month=${month}&tz=${encodeURIComponent(tz)}` : null);
  const byDay = useMemo(() => {
    const m = new Map<number, { status: string; event: EventCardT }[]>();
    for (const it of data?.items ?? []) {
      const d = new Date(it.event.startsAt).getDate();
      m.set(d, [...(m.get(d) ?? []), it]);
    }
    return m;
  }, [data]);
  if (!me) return <NeedSignIn what="see your calendar" />;
  const items = [...(data?.items ?? [])].sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  const count = (status: string) => items.filter((i) => i.status === status).length;
  const first = new Date(ym.y, ym.m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(ym.y, ym.m, 0).getDate();
  const shift = (d: number) => setYm(({ y, m }) => (m + d < 1 ? { y: y - 1, m: 12 } : m + d > 12 ? { y: y + 1, m: 1 } : { y, m: m + d }));
  const today = now.getFullYear() === ym.y && now.getMonth() + 1 === ym.m ? now.getDate() : -1;
  return (
    <div className="ev-page">
      <header className="mdp-page-head">
        <h1>My calendar</h1>
        <div className="ev-actions">
          <button className="mdp-btn" aria-label="Previous month" onClick={() => shift(-1)}>
            <ChevronLeft size={16} />
          </button>
          <h2 className="ev-month" aria-live="polite">
            {first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
          </h2>
          <button className="mdp-btn" aria-label="Next month" onClick={() => shift(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
        <HeadArt name="events" priority />
      </header>
      <CalendarSubscription key={me.id} />
      {items.length > 0 && (
        <section className="ev-overview" aria-label="Calendar overview">
          <Fact tone="blue" icon={CalendarDays} value={String(items.length)} label={items.length === 1 ? "Plan this month" : "Plans this month"} />
          <Fact tone="green" icon={Check} value={String(count("GOING"))} label="Going" />
          <Fact tone="purple" icon={CalendarHeart} value={String(count("INTERESTED"))} label="Interested" />
        </section>
      )}
      {error && <ErrorBox error={error} retry={reload} />}
      {loading && <Loading label="Loading calendar" />}
      {!loading && (
        <>
          <div className="ev-cal" aria-label="Month">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="ev-cal-h" aria-hidden="true">
                {d}
              </div>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <div key={"x" + i} className="ev-cal-d ev-cal-empty" />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = i + 1,
                list = byDay.get(d) ?? [];
              return (
                <div key={d} className={"ev-cal-d" + (d === today ? " ev-cal-today" : "")}>
                  <span className="ev-cal-n">{d}</span>
                  {list.map((it) => (
                    <Link key={it.event.id} href={`/events/${it.event.slug}`} className={"ev-cal-e ev-st-" + it.status.toLowerCase()} title={`${it.event.title} (${rsvpLabel(it.status)})`}>
                      {fmtDate(it.event.startsAt, undefined, { hour: "2-digit", minute: "2-digit" })} {it.event.title}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
          {items.length > 0 && (
            <section className="ui-card ev-agenda" aria-labelledby="agenda-h">
              <h2 id="agenda-h">Your plans</h2>
              <ul>
                {items.map((it) => (
                  <li key={it.event.id}>
                    <DateStamp iso={it.event.startsAt} />
                    <span className="ev-agenda-text">
                      <Link href={`/events/${it.event.slug}`}>{it.event.title}</Link>
                      <small>
                        <time dateTime={it.event.startsAt}>{fmtDate(it.event.startsAt, undefined, { weekday: "long", hour: "2-digit", minute: "2-digit" })}</time>
                        {it.event.venueName || it.event.city ? ` · ${it.event.venueName || it.event.city!.name}` : ""}
                      </small>
                    </span>
                    <span className={"ev-agenda-status ev-st-" + it.status.toLowerCase()}>{rsvpLabel(it.status)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!items.length && (
            <Empty title="Nothing planned this month">
              <p>
                Events you mark as Going or Interested appear here. <Link href="/events">Find events</Link>.
              </p>
            </Empty>
          )}
        </>
      )}
    </div>
  );
}
