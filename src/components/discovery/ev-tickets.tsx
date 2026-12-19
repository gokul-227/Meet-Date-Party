"use client";
// /events/tickets (QR tickets) and /events/calendar (month view of the user's RSVPs).
import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Compass, Ticket } from "lucide-react";
import type { ModuleProps } from "./router";
import { Empty, ErrorBox, Loading, NeedSignIn, QrCode, fmtDate, rsvpLabel, useApi, type EventCardT } from "./ev-common";

type TicketT = { id: string; status: string; ticketCode: string | null; checkedInAt: string | null; event: EventCardT };

export function MyTickets({ me }: ModuleProps) {
  const [past, setPast] = useState(false);
  const { data, error, loading, reload } = useApi<TicketT[]>(me ? `tickets${past ? "?past=1" : ""}` : null);
  if (!me) return <NeedSignIn what="see your tickets" />;
  return (
    <div className="ev-page">
      <header className="mdp-page-head">
        <div className="ticket-title"><span className="ticket-title-icon" aria-hidden="true"><Ticket size={21} /></span><div><span className="mdp-kicker">Your event plans</span><h1>My tickets</h1><p className="mdp-muted">Keep event details and entry codes ready in one place.</p></div></div>
        <div className="ev-tabs ev-tabs-light" role="tablist">
          <button role="tab" aria-selected={!past} onClick={() => setPast(false)}>
            Upcoming
          </button>
          <button role="tab" aria-selected={past} onClick={() => setPast(true)}>
            Past
          </button>
        </div>
      </header>
      <section className="ev-overview" aria-label="Ticket overview"><div><span className="ev-overview-icon ev-overview-blue" aria-hidden="true"><Ticket size={20} /></span><span><b>{data?.length ?? 0}</b><small>{past ? "Past tickets loaded" : "Upcoming tickets loaded"}</small></span></div><div><span className="ev-overview-icon ev-overview-green" aria-hidden="true"><CalendarDays size={20} /></span><span><b>Ready when you are</b><small>Save event dates to your calendar</small></span></div><div><span className="ev-overview-icon ev-overview-purple" aria-hidden="true"><Ticket size={20} /></span><span><b>Entry details</b><small>Show your code at the door</small></span></div></section>
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading label="Loading tickets" />
      ) : !data?.length ? (
        <Empty title={past ? "No past tickets" : "No upcoming tickets"}>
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
            {first.toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" })}
          </h2>
          <button className="mdp-btn" aria-label="Next month" onClick={() => shift(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </header>
      <section className="ev-overview" aria-label="Calendar overview">
        <div><span className="ev-overview-icon ev-overview-blue" aria-hidden="true"><CalendarDays size={20} /></span><span><b>{Array.from(byDay.values()).reduce((sum, list) => sum + list.length, 0)}</b><small>Plans this month</small></span></div>
        <div><span className="ev-overview-icon ev-overview-green" aria-hidden="true"><Check size={20} /></span><span><b>Going &amp; interested</b><small>Your saved event plans</small></span></div>
        <div><span className="ev-overview-icon ev-overview-purple" aria-hidden="true"><Compass size={20} /></span><span><b>Pick a date</b><small>Open an event for details</small></span></div>
      </section>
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
          {!data?.items.length && (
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
