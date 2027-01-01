"use client";
// /events/tickets (QR tickets) and /events/calendar (month view of the user's RSVPs).
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import { RemoteImg } from "@/components/remote-img";
import { eventCover, wideCover } from "@/lib/media/covers";
import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import Link from "next/link";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Handshake,
  QrCode as QrIcon,
} from "lucide-react";
import type { ModuleProps } from "./router";
import {
  DateStamp,
  ErrorBox,
  Loading,
  NeedSignIn,
  QrCode,
  fmtDate,
  rsvpLabel,
  useApi,
  whenText,
  type EventCardT,
} from "./ev-common";

type TicketT = {
  id: string;
  status: string;
  ticketCode: string | null;
  checkedInAt: string | null;
  event: EventCardT;
};

type Tab = "upcoming" | "hosting" | "past";

export function MyTickets({ me }: ModuleProps) {
  const [tab, setTab] = useState<Tab>("upcoming");
  const past = tab === "past";
  const { data, error, loading, reload } = useApi<TicketT[]>(
    me && tab !== "hosting" ? `tickets${past ? "?past=1" : ""}` : null,
  );
  if (!me) return <NeedSignIn what="see your tickets" />;
  const [next, ...later] = past ? [] : (data ?? []);
  const rows = past ? (data ?? []) : later;
  return (
    <div className="ev-page">
      <header className="evj-head">
        <h1>Your events</h1>
        <nav className="evj-make" aria-label="Event shortcuts">
          <Link className="mdp-btn mdp-primary" href="/events/new">
            <CalendarPlus size={18} aria-hidden /> Create new event
          </Link>
        </nav>
      </header>
      <div className="evj-row" role="tablist" aria-label="Your events">
        {(
          [
            ["upcoming", "Going"],
            ["hosting", "Hosting"],
            ["past", "Past"],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === "hosting" ? (
        <Hosting />
      ) : error ? (
        <ErrorBox error={error} retry={reload} />
      ) : loading ? (
        <Loading label="Loading tickets" />
      ) : !data?.length ? (
        <section className="goj-first">
          <h2>{past ? "No nights out yet" : "Where are you going next?"}</h2>
          <p>
            {past
              ? "Events you went to are kept here."
              : "Say you’re going and your ticket waits here."}
          </p>
          <Link className="mdp-btn mdp-primary" href="/events">
            Find an event
          </Link>
        </section>
      ) : (
        <>
          {next && <NextTicket t={next} />}
          {rows.length > 0 && (
            <ul
              className="tkt-list"
              aria-label={past ? "Past events" : "Later"}
            >
              {rows.map((t) => (
                <li key={t.id}>
                  <TicketRow t={t} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

const ticketState = (t: TicketT) =>
  t.event.status === "CANCELED"
    ? "Canceled"
    : t.checkedInAt
      ? "Checked in"
      : t.status === "WAITLIST"
        ? "You'll get a ticket if a spot opens up."
        : t.status === "PENDING_APPROVAL"
          ? "Waiting for the host to approve."
          : "";

/** The next event, ready for the door: the picture, the code and what people need on the way. */
function NextTicket({ t }: { t: TicketT }) {
  const e = t.event;
  return (
    <article className="tkt-next">
      <RemoteImg
        src={wideCover(eventCover(e).src)}
        alt=""
        fill
        sizes="(max-width: 1180px) 100vw, 1180px"
        preload
      />
      <div className="tkt-next__text">
        <em>Up next</em>
        <time dateTime={e.startsAt} suppressHydrationWarning>
          {whenText(e.startsAt, e.timezone)}
        </time>
        <h2>
          <Link href={`/events/${e.slug}`}>{e.title}</Link>
        </h2>
        <p>{[e.venueName, e.city?.name].filter(Boolean).join(", ")}</p>
        {ticketState(t) && <p className="tkt-state">{ticketState(t)}</p>}
        <div className="mdp-actions">
          <Link
            className="mdp-btn mdp-primary"
            href={`/go-together/event/${e.id}`}
          >
            <Handshake size={20} aria-hidden /> Find company
          </Link>
          <a className="mdp-btn" href={`/api/events/${e.id}/ics`} download>
            <CalendarPlus size={20} aria-hidden /> Add to calendar
          </a>
        </div>
      </div>
      {t.ticketCode && (
        <div className="tkt-next__code">
          <QrCode
            text={t.ticketCode}
            size={190}
            label={`QR ticket for ${e.title}`}
          />
          <b>Show at the door</b>
          <code>{t.ticketCode}</code>
        </div>
      )}
    </article>
  );
}

function TicketRow({ t }: { t: TicketT }) {
  const e = t.event;
  return (
    <article className="mdp-card tkt-row">
      <Link
        className="tkt-row__pic"
        href={`/events/${e.slug}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        <RemoteImg src={eventCover(e).src} alt=" " fill sizes="160px" />
      </Link>
      <div>
        <time dateTime={e.startsAt} suppressHydrationWarning>
          {whenText(e.startsAt, e.timezone)}
        </time>
        <Link href={`/events/${e.slug}`}>
          <strong>{e.title}</strong>
        </Link>
        <small>
          {ticketState(t) ||
            [e.venueName, e.city?.name].filter(Boolean).join(", ")}
        </small>
      </div>
      {t.ticketCode && (
        <details>
          <summary>
            <QrIcon size={20} aria-hidden /> Ticket
          </summary>
          <div className="tkt-next__code">
            <QrCode
              text={t.ticketCode}
              size={190}
              label={`QR ticket for ${e.title}`}
            />
            <code>{t.ticketCode}</code>
            <a href={`/api/events/${e.id}/ics`} download>
              Add to calendar
            </a>
          </div>
        </details>
      )}
    </article>
  );
}

/** Events this member created or manages, so none gets lost after publishing. */
function Hosting() {
  const { data, error, loading, reload } = useApi<EventCardT[]>("events/mine");
  const [now] = useState(() => Date.now());
  if (loading) return <Loading label="Loading your events" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data?.length)
    return (
      <section className="goj-first">
        <h2>Host your first event</h2>
        <p>Three short steps. Free, and live right away.</p>
        <Link className="mdp-btn mdp-primary" href="/events/new">
          Create an event
        </Link>
      </section>
    );
  const over = (e: EventCardT) =>
    new Date(e.endsAt ?? e.startsAt).getTime() < now - 6 * 3600000;
  const sorted = [...data].sort(
    (a, b) =>
      Number(over(a)) - Number(over(b)) ||
      (over(a)
        ? b.startsAt.localeCompare(a.startsAt)
        : a.startsAt.localeCompare(b.startsAt)),
  );
  return (
    <div className="goj-plans">
      {sorted.map((e) => (
        <Link key={e.id} className="goj-plan" href={`/events/${e.slug}/manage`}>
          <RemoteImg
            src={eventCover(e).src}
            alt=" "
            fill
            sizes="(max-width: 600px) 100vw, 400px"
          />
          <em>
            {e.status === "CANCELED"
              ? "Canceled"
              : e.status === "PENDING_REVIEW"
                ? "Being checked"
                : over(e)
                  ? "Over"
                  : "Live"}
          </em>
          <time dateTime={e.startsAt} suppressHydrationWarning>
            {whenText(e.startsAt, e.timezone)}
          </time>
          <strong>{e.title}</strong>
          <span>{e.counts.going} going</span>
        </Link>
      ))}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
function CalendarSubscription() {
  const { data, error, reload, loading } = useApi<{ active: boolean }>(
    "calendar-feed",
  );
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function change(action: "create" | "revoke") {
    setBusy(true);
    setFailure("");
    try {
      const result = await api<{ path?: string }>(
        "calendar-feed/" + action,
        {},
      );
      setLink(
        result.path ? new URL(result.path, window.location.origin).href : "",
      );
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mdp-card">
      <summary>Show my plans in my phone’s calendar</summary>
      <p>
        Anyone with this link can see titles and times of public events marked
        Going, including cancellations. Adult listings are excluded.
      </p>
      <p>
        Copy the link now and add it as a subscription. Replacing or revoking it
        stops future refreshes. Your calendar may keep earlier copies.
      </p>
      {error ? (
        <ErrorBox error={error} retry={reload} />
      ) : (
        data && (
          <>
            <button
              className="mdp-btn"
              disabled={busy || loading}
              onClick={() => change("create")}
            >
              {data.active ? "Replace link" : "Create link"}
            </button>
            {data.active && (
              <button
                className="mdp-btn"
                disabled={busy || loading}
                onClick={() => change("revoke")}
              >
                Revoke link
              </button>
            )}
          </>
        )
      )}
      {link && (
        <label>
          Private calendar link{" "}
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      {failure && <p role="alert">{failure}</p>}
    </details>
  );
}

export function EventCalendar({ me }: ModuleProps) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";
  const month = `${ym.y}-${pad(ym.m)}`;
  const { data, error, loading, reload } = useApi<{
    items: { status: string; event: EventCardT }[];
  }>(me ? `events/calendar?month=${month}&tz=${encodeURIComponent(tz)}` : null);
  const byDay = useMemo(() => {
    const m = new Map<number, { status: string; event: EventCardT }[]>();
    for (const it of data?.items ?? []) {
      const d = new Date(it.event.startsAt).getDate();
      m.set(d, [...(m.get(d) ?? []), it]);
    }
    return m;
  }, [data]);
  if (!me) return <NeedSignIn what="see your calendar" />;
  const items = [...(data?.items ?? [])].sort((a, b) =>
    a.event.startsAt.localeCompare(b.event.startsAt),
  );
  const first = new Date(ym.y, ym.m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(ym.y, ym.m, 0).getDate();
  const shift = (d: number) =>
    setYm(({ y, m }) =>
      m + d < 1
        ? { y: y - 1, m: 12 }
        : m + d > 12
          ? { y: y + 1, m: 1 }
          : { y, m: m + d },
    );
  const today =
    now.getFullYear() === ym.y && now.getMonth() + 1 === ym.m
      ? now.getDate()
      : -1;
  return (
    <div className="ev-page">
      <header className="evj-head">
        <h1>My calendar</h1>
        <div className="cal-month">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shift(-1)}
          >
            <ChevronLeft size={22} aria-hidden />
          </button>
          <h2 aria-live="polite">
            {first.toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
            })}
          </h2>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => shift(1)}
          >
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>
      </header>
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
                <div
                  key={d}
                  className={"ev-cal-d" + (d === today ? " ev-cal-today" : "")}
                >
                  <span className="ev-cal-n">{d}</span>
                  {list.map((it) => (
                    <Link
                      key={it.event.id}
                      href={`/events/${it.event.slug}`}
                      className={"ev-cal-e ev-st-" + it.status.toLowerCase()}
                      title={`${it.event.title} (${rsvpLabel(it.status)})`}
                    >
                      {fmtDate(it.event.startsAt, undefined, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      {it.event.title}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
          {items.length > 0 && (
            <section className="mdp-card ev-agenda" aria-labelledby="agenda-h">
              <h2 id="agenda-h">Your plans</h2>
              <ul>
                {items.map((it) => (
                  <li key={it.event.id}>
                    <DateStamp iso={it.event.startsAt} />
                    <span className="ev-agenda-text">
                      <Link href={`/events/${it.event.slug}`}>
                        {it.event.title}
                      </Link>
                      <small>
                        <time dateTime={it.event.startsAt}>
                          {fmtDate(it.event.startsAt, undefined, {
                            weekday: "long",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                        {it.event.venueName || it.event.city
                          ? ` · ${it.event.venueName || it.event.city!.name}`
                          : ""}
                      </small>
                    </span>
                    <span
                      className={
                        "ev-agenda-status ev-st-" + it.status.toLowerCase()
                      }
                    >
                      {rsvpLabel(it.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!items.length && (
            <section className="goj-first">
              <h2>Nothing planned this month</h2>
              <Link className="mdp-btn mdp-primary" href="/events">
                Find an event
              </Link>
            </section>
          )}
          <CalendarSubscription key={me.id} />
        </>
      )}
    </div>
  );
}
