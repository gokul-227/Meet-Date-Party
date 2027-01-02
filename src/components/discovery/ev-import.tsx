"use client";
// /events/import: an organiser lists many events without staff. Connect a calendar link (stays up to date) or bring a
// file or a copied table, check every event, publish.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, CheckCircle2, Clock, FileUp, RefreshCw, Trash2 } from "lucide-react";
import { ToolHead } from "@/components/creator/tool-head";
import "./ev-import.css";
import { api } from "@/lib/client";
import { EVENT_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { useCity } from "./shell-widgets";
import { CityField } from "./create-page";
import { NeedSignIn, Status, useApi, whenText } from "./ev-common";

type Row = { title: string; startsAt: string; endsAt: string | null; venueName: string; address: string; category: string; price: string; ticketUrl: string; description: string; recurrence: string; problem: string };
type Preview = { kind: "calendar" | "table"; total: number; left: number; timezone: string; rows: Row[] };
type Feed = { id: string; name: string; url: string; enabled: boolean; pausedByOwner: boolean; lastSyncAt: string | null; lastStatus: string; events: number; city: { slug: string; name: string } | null; job: { status: string; error: string; failed: number } | null };
type Msg = { ok?: string; err?: string };
type Added = { created: number; skipped: number; pending: number; events: { slug: string; title: string; startsAt: string; venueName: string; live: boolean }[] };

const EXAMPLE = "title,start,end,place,address,category,price,ticket link,description\nSalsa night,2027-02-12 21:00,2027-02-13 02:00,Club Example,Main Street 1,party,10,https://example.com/tickets,Beginners welcome";

/** Shows and reads a start time in the city's own zone, whatever zone the organiser's device uses. */
const wall = (iso: string, tz: string) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(+d)) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const fromWall = (local: string, tz: string) => {
  if (!local) return "";
  const want = Date.parse(local + "Z");
  let t = want;
  for (let i = 0; i < 2; i++) t += want - Date.parse(wall(new Date(t).toISOString(), tz) + "Z");
  return new Date(t).toISOString();
};

export function EventImport({ me }: ModuleProps) {
  const city = useCity();
  const feeds = useApi<{ items: Feed[]; max: number }>(me ? "event-import/feeds" : null);
  const mine = useApi<{ id: string; name: string }[]>(me ? "organizers?mine=1" : null);
  const [way, setWay] = useState<"link" | "file">("link");
  const [url, setUrl] = useState(""),
    [text, setText] = useState(""),
    [category, setCategory] = useState("social"),
    [organizerId, setOrganizer] = useState(""),
    [orgName, setOrgName] = useState(""),
    [isAdult, setAdult] = useState(false),
    [rights, setRights] = useState(false);
  const [found, setFound] = useState<Preview | null>(null),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState<Msg>({}),
    [added, setAdded] = useState<Added | null>(null);
  const top = useRef<HTMLOListElement>(null);
  const step = added ? 3 : found ? 2 : 1;
  useEffect(() => {
    if (step > 1) top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); // each step starts at its top
  }, [step]);
  const reading = feeds.data?.items.some((f) => ["QUEUED", "RUNNING"].includes(f.job?.status ?? ""));
  const { reload } = feeds;
  useEffect(() => {
    if (!reading) return;
    const t = setTimeout(reload, 4000);
    return () => clearTimeout(t);
  }, [reading, reload, feeds.data]);
  if (!me) return <NeedSignIn what="add your events" />;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg({});
    try {
      await fn();
    } catch (e) {
      setMsg({ err: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const check = (source: { url: string } | { text: string }) => run(async () => setFound(await api<Preview>("event-import/preview", { ...source, city: city!.slug, category })));
  const owner = { organizerId: organizerId && organizerId !== "__new" ? organizerId : null, newOrganizer: organizerId === "__new" ? { name: orgName } : null };
  const reset = () => {
    setFound(null);
    setUrl("");
    setText("");
    setRights(false);
  };
  const setRow = (i: number, patch: Partial<Row>) => setFound((f) => f && { ...f, rows: f.rows.map((r, n) => (n === i ? { ...r, ...patch, problem: "" } : r)) });
  const good = found?.rows.filter((r) => !r.problem) ?? [];
  const connects = way === "link" && found?.kind === "calendar";

  return (
    <div className="ev-page ev-import">
      <ToolHead
        icon={<CalendarPlus size={22} />}
        title="Add your events"
        sub="Free for clubs, organisers, venues and city guides. You check everything before it goes live."
      />
      <ol className="imp-path" ref={top} aria-label="Steps">
        {["Bring your events", "Check them", "Live"].map((label, i) => (
          <li key={label} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-now" : undefined} aria-current={i + 1 === step ? "step" : undefined}>
            <span aria-hidden="true">{i + 1 < step ? "✓" : i + 1}</span> {label}
          </li>
        ))}
      </ol>

      {!!feeds.data?.items.length && (
        <section className="mdp-card" aria-labelledby="feeds-h">
          <h2 id="feeds-h">Your connected calendars</h2>
          <ul className="ev-feeds">
            {feeds.data.items.map((f) => (
              <FeedRow key={f.id} f={f} act={(path, data) => run(async () => { await api(`event-import/feeds/${f.id}/${path}`, data ?? {}); reload(); })} busy={busy} />
            ))}
          </ul>
        </section>
      )}

      {added ? (
        <section className="mdp-card imp-done" aria-labelledby="done-h">
          <h2 id="done-h">
            <CheckCircle2 size={24} aria-hidden="true" />
            {added.created === 1 ? "1 event added" : `${added.created} events added`}
          </h2>
          <p className="mdp-muted">
            {added.pending ? `${added.pending} wait for a check by our team; the others are live now.` : "They are live now."}
            {added.skipped ? ` ${added.skipped} were already listed.` : ""}
          </p>
          <ul className="imp-list">
            {added.events.map((e) => (
              <li key={e.slug}>
                <Link href={`/events/${e.slug}`}>{e.title}</Link>
                <span>{whenText(e.startsAt)}{e.venueName && ` · ${e.venueName}`}</span>
                {!e.live && <small className="imp-wait"><Clock size={14} aria-hidden="true" /> Waiting for a check</small>}
              </li>
            ))}
          </ul>
          <div className="ev-actions">
            <button type="button" className="mdp-btn mdp-primary" onClick={() => { setAdded(null); setMsg({}); }}>Add more events</button>
            <Link className="mdp-btn" href="/events/tickets">Your events</Link>
          </div>
        </section>
      ) : !found ? (
        <section className="mdp-card mdp-form" aria-labelledby="add-h">
          <h2 id="add-h">Where are your events now?</h2>
          <div className="ev-ways">
            <button type="button" aria-pressed={way === "link"} onClick={() => setWay("link")}>
              <CalendarPlus size={22} aria-hidden="true" />
              <b>In an online calendar</b>
              <small>Paste the link once. New dates and changes appear here by themselves.</small>
            </button>
            <button type="button" aria-pressed={way === "file"} onClick={() => setWay("file")}>
              <FileUp size={22} aria-hidden="true" />
              <b>In a file or a table</b>
              <small>A spreadsheet saved as CSV, a calendar file (.ics), or rows you copy and paste.</small>
            </button>
          </div>
          <div className="ev-row">
            <CityField name={city?.name} />
            <label>
              Kind of events
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {EVENT_CATEGORIES.map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          {way === "link" ? (
            <form key="link" onSubmit={(e) => { e.preventDefault(); void check({ url }); }}>
              <label>
                Calendar link
                <input name="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/calendar.ics" inputMode="url" autoComplete="off" />
                <small>In your calendar or website look for “Subscribe”, “iCal” or “Public address in iCal format”. The calendar must be public.</small>
              </label>
              <button className="mdp-btn mdp-primary" disabled={busy || !city}>{busy ? "Reading your calendar…" : "Show my events"}</button>
            </form>
          ) : (
            <form key="file" onSubmit={(e) => { e.preventDefault(); void check({ text }); }}>
              <label>
                Choose a file (.csv or .ics)
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,.ics,text/csv,text/calendar"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 1_000_000) return setMsg({ err: "This file is larger than 1 MB. Split it into smaller files." });
                    setMsg({});
                    setText(await file.text());
                  }}
                />
              </label>
              <label>
                Or paste your rows here
                <textarea name="rows" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} />
                <small>
                  The first line has the column names: title and start are enough. <a href={"data:text/csv;charset=utf-8," + encodeURIComponent(EXAMPLE)} download="events-example.csv">Download an example</a>
                </small>
              </label>
              <button className="mdp-btn mdp-primary" disabled={busy || !city || !text.trim()}>{busy ? "Reading…" : "Show my events"}</button>
            </form>
          )}
          {!city && <small>Choose a city first.</small>}
          <Status msg={msg} />
        </section>
      ) : (
        <section className="mdp-card mdp-form" aria-labelledby="check-h">
          <h2 id="check-h">{found.total === 1 ? "We found 1 event" : `We found ${found.total} events`}</h2>
          <p className="mdp-muted">
            Times are shown for {city?.name}.{found.left > 0 && ` ${found.left} past or cancelled ${found.left === 1 ? "entry was" : "entries were"} left out.`}
            {good.length < found.rows.length && ` ${found.rows.length - good.length} need a fix; they are marked below.`}
            {found.total > found.rows.length && (connects ? ` The first ${found.rows.length} are shown.` : ` You can publish ${found.rows.length} at a time; add the rest afterwards.`)}
          </p>
          <ul className="ev-import-rows">
            {found.rows.map((r, i) => (
              <li key={i} className={r.problem ? "has-problem" : undefined}>
                {connects ? (
                  <>
                    <b>{r.title}</b>
                    <span>{r.startsAt ? whenText(r.startsAt) : "No date"}{r.venueName && ` · ${r.venueName}`}{r.recurrence && " · repeats"}</span>
                  </>
                ) : (
                  <div className="ev-row">
                    <label>Title<input value={r.title} maxLength={140} onChange={(e) => setRow(i, { title: e.target.value })} /></label>
                    <label>Starts<input type="datetime-local" value={wall(r.startsAt, found.timezone)} onChange={(e) => setRow(i, { startsAt: fromWall(e.target.value, found.timezone), endsAt: null })} /></label>
                    <label>Place<input value={r.venueName} maxLength={140} onChange={(e) => setRow(i, { venueName: e.target.value })} /></label>
                    <button type="button" className="mdp-btn" aria-label={`Remove ${r.title || "row " + (i + 1)}`} onClick={() => setFound({ ...found, total: found.total - 1, rows: found.rows.filter((_, n) => n !== i) })}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                )}
                {r.problem && <small role="note">{r.problem}{connects && " We skip it until it is fixed in your calendar."}</small>}
              </li>
            ))}
          </ul>
          <label>
            Publish as
            <select value={organizerId} onChange={(e) => setOrganizer(e.target.value)}>
              <option value="">{me.name}</option>
              {mine.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              <option value="__new">A new organiser page…</option>
            </select>
          </label>
          {organizerId === "__new" && <label>Name of the organiser page<input required minLength={2} maxLength={100} value={orgName} onChange={(e) => setOrgName(e.target.value)} /></label>}
          <label className="ev-check"><input type="checkbox" checked={isAdult} onChange={(e) => setAdult(e.target.checked)} /> These events show adult content (18+). Our team checks them first.</label>
          <label className="ev-check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} /> I organise these events or may publish them.</label>
          <Status msg={msg} />
          <div className="ev-actions">
            {connects ? (
              <button className="mdp-btn mdp-primary" disabled={busy || !rights || !good.length} onClick={() => run(async () => {
                const r = await api<{ name: string; events: number }>("event-import/feeds", { url, city: city!.slug, category, isAdult, rights: true, ...owner });
                reset();
                reload();
                setMsg({ ok: `${r.name} is connected. ${r.events} events are being added now, and changes follow twice a day.` });
              })}>{busy ? "Connecting…" : "Connect and publish"}</button>
            ) : (
              <button className="mdp-btn mdp-primary" disabled={busy || !rights || !good.length} onClick={() => run(async () => {
                const rows = good.map(({ problem: _, ...r }) => r);
                const r = await api<Added>("event-import/events", { city: city!.slug, isAdult, rights: true, rows, ...owner });
                const left = found.rows.filter((x) => x.problem);
                if (left.length) {
                  setFound({ ...found, total: left.length, rows: left });
                  setMsg({ ok: `${r.created} ${r.created === 1 ? "event" : "events"} added. Fix the rows below to add them too.` });
                } else {
                  reset();
                  setAdded(r);
                }
              })}>{busy ? "Publishing…" : `Publish ${good.length} ${good.length === 1 ? "event" : "events"}`}</button>
            )}
            <button type="button" className="mdp-btn" onClick={() => { setFound(null); setMsg({}); }}>Back</button>
          </div>
        </section>
      )}
      {!found && !added && msg.ok && <p><Link href="/organizers">See your organiser pages</Link></p>}
    </div>
  );
}

function FeedRow({ f, act, busy }: { f: Feed; act: (path: string, data?: unknown) => void; busy: boolean }) {
  const [removing, setRemoving] = useState(false);
  const active = ["QUEUED", "RUNNING"].includes(f.job?.status ?? "");
  const state = active ? "Reading it now…" : !f.enabled ? (f.pausedByOwner ? "Paused" : "Paused by our team") : f.lastStatus === "FAILED" ? f.job?.error || "We could not read it. Check the link." : f.lastSyncAt ? `Up to date, last read ${whenText(f.lastSyncAt)}` : "Waiting for the first read";
  return (
    <li>
      <div>
        <b>{f.name}</b>
        <small>{f.events} events{f.city && ` · ${f.city.name}`} · {state}</small>
        {!!f.job?.failed && !active && <small>{f.job.failed} entries could not be read.</small>}
      </div>
      {removing ? (
        <div className="ev-actions">
          <span>Also cancel its upcoming events?</span>
          <button className="mdp-btn" disabled={busy} onClick={() => act("remove", { events: "cancel" })}>Yes, cancel them</button>
          <button className="mdp-btn" disabled={busy} onClick={() => act("remove", { events: "keep" })}>No, keep them</button>
          <button className="mdp-btn" onClick={() => setRemoving(false)}>Back</button>
        </div>
      ) : (
        <div className="ev-actions">
          {(f.enabled || f.pausedByOwner) && <button className="mdp-btn" disabled={busy || active} onClick={() => act(f.enabled ? "sync" : "resume")}><RefreshCw size={16} aria-hidden="true" /> {f.enabled ? "Update now" : "Resume"}</button>}
          {f.enabled && <button className="mdp-btn" disabled={busy} onClick={() => act("pause")}>Pause</button>}
          <button className="mdp-btn" disabled={busy} onClick={() => setRemoving(true)}>Remove</button>
        </div>
      )}
    </li>
  );
}
