"use client";
// Dashboard, Data (refresh jobs, SerpApi), Support, Platform (flags, announcements, incidents, integrations,
// usage) and Compliance (audit log, security events).
import type { QueueRow } from "@/lib/admin/queue";
import { useConfirm as usePrompt } from "@/components/ui/confirm-dialog";
import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { api } from "@/lib/client";
import { Activity, Database, Megaphone, Server, ShieldAlert, Users } from "lucide-react";
import { AdminIntegrations as SlackLinkPanel } from "./slack-link";
import { actionWords, Columns, CompactEmpty, Donut, Drawer, Empty, Failure, Head, Kpi, ListBody, Loading, Masked, Meter, Monogram, Search, Select, Status, Table, Toolbar, adminPost, useAdmin, useConfirm, useList, usePerms, when, words, signupHint } from "./kit";

// ───────────── Dashboard ─────────────
type Kpis = { users: number; signupsToday: number; signups7d: number; dau: number; eventsLive: number; venues: number; communities: number; posts: number; creators: number; datingProfiles: number | null; activeSubscriptions: number; revenue30dCents: number; queues: { openReports: number; pendingCreators: number; openTickets: number; openIncidents: number } };
type Series = { day: string; n: number }[];
type Health = { db: { ok: boolean; ms: number }; deploy: { runningSha: string | null; recordedSha: string | null; at: string | null }; refresh: { id: string; status: string; startedAt: string; finishedAt: string | null; running: number } | null; usage: { name: string; used: number; limit: number; unit: string }[]; uptimeSeconds: number };

export function AdminDashboard() {
  const perms = usePerms();
  const k = useAdmin<Kpis>("console/dashboard");
  const c = useAdmin<{ signups: Series; posts: Series; events: Series }>("console/dashboard/charts");
  const h = useAdmin<Health>("console/dashboard/health");
  const queue = useAdmin<{ rows: QueueRow[]; datingAvailable: boolean }>("console/queue?status=OPEN&take=4");
  const people = useAdmin<{ rows: {id:string; username:string; createdAt:string}[] }>("console/users?take=4");
  const imports = useAdmin<{ items: {id:string; source?:{name:string}; status:string; failed:number; createdAt:string}[] }>("admin-sources/jobs?page=1");
  const [api_, setApi] = useState<string>("");

  const d = k.data;
  const signupTrend = c.data ? (() => {
    const recent = c.data.signups.slice(-7).reduce((sum, day) => sum + day.n, 0);
    const previous = c.data.signups.slice(-14, -7).reduce((sum, day) => sum + day.n, 0);
    if (!previous) return { label: `${recent} in 7d`, direction: recent > 0 ? "up" as const : "flat" as const };
    const change = Math.round(((recent - previous) / previous) * 100);
    return {
      label: `${change >= 0 ? "+" : ""}${change}%`,
      direction: change > 0 ? "up" as const : change < 0 ? "down" as const : "flat" as const,
    };
  })() : null;
  return (
    <section>
      <Head title="Overview" sub="Platform activity, queues and system health." accent="blue">
        <Button href="/admin/queue" variant="primary">Review reports</Button>
        <Button href="/admin/sources">Manage sources</Button>
        <Button size="sm" onClick={() => { queue.reload(); people.reload(); imports.reload(); k.reload(); c.reload(); h.reload(); fetch("/api/health").then((r) => setApi(`${r.status} ${r.ok ? "OK" : "DOWN"}`)).catch(() => setApi("unreachable")); }}>Refresh</Button>
      </Head>
      <div className="adm-chart-grid">
        <Card pad className="adm-overview-card adm-accent-red">
          <div className="adm-card-head">
            <div className="adm-card-head__title">
              <span className="adm-card-tile" aria-hidden="true"><ShieldAlert size={18} /></span>
              <h2>Moderation queue</h2>
            </div>
            {queue.data && <Status value={queue.data.rows.length ? "OPEN" : "OK"} />}
          </div>
          <div className="adm-overview-card__body">
            {queue.error ? <Failure error={queue.error} retry={queue.reload} /> : !queue.data ? <Loading rows={3} /> : <>
              {!queue.data.datingAvailable && <p className="adm-note">Dating reports are unavailable.</p>}
              {queue.data.rows.length ? queue.data.rows.slice(0, 4).map((r) => (
                <Link className="adm-preview" href={r.actionHref} key={r.key}>
                  <span>{r.reason || r.targetType}</span>
                  <small>{r.source}</small>
                </Link>
              )) : <CompactEmpty>No open reports from available sources.</CompactEmpty>}
            </>}
          </div>
          <div className="adm-overview-card__foot">
            <Link className="adm-link" href="/admin/queue">View queue</Link>
          </div>
        </Card>
        <Card pad className="adm-overview-card adm-accent-green">
          <div className="adm-card-head">
            <div className="adm-card-head__title">
              <span className="adm-card-tile" aria-hidden="true"><Users size={18} /></span>
              <h2>Recent sign-ups</h2>
            </div>
          </div>
          <div className="adm-overview-card__body">
            {people.error ? <Failure error={people.error} retry={people.reload} /> : !people.data ? <Loading rows={3} /> : people.data.rows.length ? people.data.rows.slice(0, 4).map((u) => (
              <div className="adm-preview" key={u.id}>
                <span className="adm-identity"><Monogram label={u.username} /><span>@{u.username}</span></span>
                <small>{when(u.createdAt)}</small>
              </div>
            )) : <CompactEmpty>No sign-ups yet.</CompactEmpty>}
          </div>
          <div className="adm-overview-card__foot">
            <Link className="adm-link" href="/admin/users">View people</Link>
          </div>
        </Card>
        <Card pad className="adm-overview-card adm-accent-teal">
          <div className="adm-card-head">
            <div className="adm-card-head__title">
              <span className="adm-card-tile" aria-hidden="true"><Database size={18} /></span>
              <h2>Import health</h2>
            </div>
          </div>
          <div className="adm-overview-card__body">
            {imports.error ? <Failure error={imports.error} retry={imports.reload} /> : !imports.data ? <Loading rows={3} /> : imports.data.items.length ? imports.data.items.slice(0, 4).map((j) => (
              <Link className="adm-preview" key={j.id} href={`/admin/imports?job=${j.id}`}>
                <span>{j.source?.name ?? when(j.createdAt)}{j.failed > 0 && ` · ${j.failed} failed`}</span>
                <Status value={j.status} />
              </Link>
            )) : <CompactEmpty>No imports yet.</CompactEmpty>}
          </div>
          <div className="adm-overview-card__foot">
            <Link className="adm-link" href="/admin/imports">View import runs</Link>
          </div>
        </Card>
      </div>
      {k.error ? <Failure error={k.error} retry={k.reload} /> : !d ? <Loading /> : (
        <>
          {/* Spec 9.1: only metrics with a verified definition and source (src/lib/admin/dashboard.ts kpis()).
              Not shown: "daily active" (sessions are never touched after sign-in, so it only counted sign-ins),
              dating profiles (separate database) and a combined revenue figure (mixed currencies; see Billing › Revenue). */}
          <div className="adm-kpi-grid adm-totals">
            <Kpi accent="blue" label="Registered accounts" value={d.users.toLocaleString("en-GB")} hint="Includes staff and suspended accounts" />
            <Kpi accent="green" label="New accounts today" value={d.signupsToday} trend={signupTrend ? { label: signupTrend.label, direction: signupTrend.direction } : undefined} hint={signupHint(d.signupsToday, d.signups7d)} />
            <Kpi accent="purple" label="Sign-ins, last 24 h" value={d.dau} hint="Distinct users with a new session in 24 h" />
            <Kpi accent="pink" label="Creators" value={d.creators.toLocaleString("en-GB")} hint="Accounts with the creator role" />
            <Kpi accent="teal" label="Upcoming public events" value={d.eventsLive.toLocaleString("en-GB")} hint="Published, public, starting from now" />
            <Kpi accent="orange" label="Active venues" value={d.venues.toLocaleString("en-GB")} hint="Venues marked active" />
            <Kpi accent="purple" label="Communities" value={d.communities.toLocaleString("en-GB")} hint="Not removed by moderators" />
            <Kpi accent="blue" label="Posts" value={d.posts.toLocaleString("en-GB")} hint="Not removed by moderators" />
            <Kpi accent="amber" label="Active creator subscriptions" value={d.activeSubscriptions} hint="Subscriptions marked active" />
          </div>
          <h2 className="adm-h2">Alerts and pending work</h2>
          <div className="adm-kpi-grid">
            <Link href="/admin/queue"><Kpi label="Open reports" hint="Social reports; dating reports are in the queue" value={d.queues.openReports} tone={d.queues.openReports ? "warn" : "ok"} /></Link>
            <Link href="/admin/creators"><Kpi label="Creators awaiting approval" value={d.queues.pendingCreators} tone={d.queues.pendingCreators ? "warn" : "ok"} /></Link>
            <Link href="/admin/support"><Kpi label="Open tickets" value={d.queues.openTickets} tone={d.queues.openTickets ? "warn" : "ok"} /></Link>
            {perms.can("platform.read") ? <Link href="/admin/incidents"><Kpi label="Open incidents" value={d.queues.openIncidents} tone={d.queues.openIncidents ? "bad" : "ok"} /></Link> : <Kpi label="Open incidents" value={d.queues.openIncidents} tone={d.queues.openIncidents ? "bad" : "ok"} />}
          </div>
        </>
      )}
      <h2 className="adm-h2">Last 30 days</h2>
      {c.error ? <Failure error={c.error} retry={c.reload} /> : c.data ? (
        <div className="adm-chart-grid">
          <Columns accent="blue" title="Sign-ups" data={c.data.signups} />
          <Columns accent="green" title="Posts" data={c.data.posts} />
          <Columns accent="purple" title="Events added" data={c.data.events} />
        </div>
      ) : <Loading />}
      {d && (
        <div className="adm-two">
          <Donut
            accent="teal"
            title="Live content & listings mix"
            items={[
              { label: "Posts", value: d.posts, color: "var(--cat-orange-fg)" },
              { label: "Events", value: d.eventsLive, color: "var(--cat-pink-fg)" },
              { label: "Venues", value: d.venues, color: "var(--cat-violet-fg)" },
              { label: "Communities", value: d.communities, color: "var(--cat-blue-fg)" },
            ]}
          />
          <Donut
            accent="orange"
            title="Open work by queue"
            items={[
              { label: "Open reports", value: d.queues.openReports, color: "var(--danger)" },
              { label: "Creator approvals", value: d.queues.pendingCreators, color: "var(--info)" },
              { label: "Support tickets", value: d.queues.openTickets, color: "var(--warning)" },
              { label: "Incidents", value: d.queues.openIncidents, color: "var(--cat-violet-fg)" },
            ]}
          />
        </div>
      )}
      <h2 className="adm-h2">System health</h2>
      {h.error ? <Failure error={h.error} retry={h.reload} /> : h.data ? (
        <div className="adm-two">
          <Card pad className="adm-overview-card adm-accent-green">
            <div className="adm-card-head">
              <div className="adm-card-head__title">
                <span className="adm-card-tile" aria-hidden="true"><Server size={18} /></span>
                <h2>Service status</h2>
              </div>
              <Status value={h.data.db.ok ? "OK" : "DOWN"} />
            </div>
            <dl className="adm-dl">
              <dt>Database</dt><dd><Status value={h.data.db.ok ? "OK" : "DOWN"} /> {h.data.db.ms} ms</dd>
              <dt>Public health check</dt><dd>{api_ || <button className="mdp-btn adm-sm" onClick={() => fetch("/api/health").then((r) => setApi(`${r.status} ${r.ok ? "OK" : "DOWN"}`)).catch(() => setApi("unreachable"))}>Check</button>}</dd>
              <dt>Running version</dt><dd><code>{h.data.deploy.runningSha?.slice(0, 12) ?? "unknown"}</code></dd>
              <dt>Last deploy</dt><dd>{h.data.deploy.at ? `${when(h.data.deploy.at)} (${h.data.deploy.recordedSha?.slice(0, 7)})` : "—"}</dd>
              <dt>Refresh job</dt><dd>{h.data.refresh ? <><Status value={h.data.refresh.status} /> {when(h.data.refresh.startedAt)}</> : "never ran"}</dd>
              <dt>Process uptime</dt><dd>{Math.round(h.data.uptimeSeconds / 60)} min</dd>
            </dl>
          </Card>
          <Card pad className="adm-overview-card adm-accent-blue">
            <div className="adm-card-head">
              <div className="adm-card-head__title">
                <span className="adm-card-tile" aria-hidden="true"><Activity size={18} /></span>
                <h2>Resource limits</h2>
              </div>
            </div>
            {!h.data.usage.length && <CompactEmpty>No usage limits reported.</CompactEmpty>}
            {h.data.usage.map((u) => <Meter key={u.name} label={u.name} used={u.used} limit={u.limit} unit={u.unit} />)}
          </Card>
        </div>
      ) : <Loading />}
    </section>
  );
}

// ───────────── Data: refresh job + SerpApi ─────────────
type Run = { id: string; status: string; trigger: string; startedAt: string; finishedAt: string | null; eventsDeleted: number; units: number; fetched: number; created: number; updated: number; failed: number; error: string };
const TRIGGER: Record<string, string> = { http: "Schedule or Run now", cli: "Server task" };
export function AdminJobs() {
  const list = useList<Run>("console/jobs");
  const serp = useAdmin<{ key: string; enabled: boolean; month: string; searches: number; cap: number; lastSyncAt: string | null }[]>("console/serpapi");
  const { ask, dialog } = useConfirm(list.reload);
  const [open, setOpen] = useState<Run | null>(null);
  return (
    <section>
      <Head title="Refresh jobs and search usage" sub="Every 2 hours a refresh job removes past events and runs part of the source imports, up to 20 minutes at a time.">
        <Button variant="primary" size="sm" onClick={() => ask({ title: "Run the refresh job now?", text: "Starts cleanup and an import slice in the background (up to 20 minutes).", path: "console/jobs/run", label: "Run now" })}>Run now</Button>
      </Head>
      <Toolbar><Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All runs"], ["RUNNING", "Running"], ["SUCCEEDED", "Succeeded"], ["PARTIAL", "Partial"], ["FAILED", "Failed"]]} /></Toolbar>
      <ListBody details={false} search state={list} caption="Refresh job runs" cols={["Started", "How it started", "Status", "Past events removed", "Imports run", "Fetched", "Created", "Updated", "Failed", "Actions"]} empty="No refresh runs yet. Choose Run now to start one."
        row={(r) => <tr key={r.id}><td data-sort={r.startedAt ?? ""}>{when(r.startedAt)}</td><td>{TRIGGER[r.trigger] ?? (r.trigger || "—")}</td><td><Status value={r.status} /></td><td>{r.eventsDeleted}</td><td>{r.units}</td><td>{r.fetched}</td><td>{r.created}</td><td>{r.updated}</td><td>{r.failed}</td><td><Button size="sm" onClick={() => setOpen(r)}>Details</Button></td></tr>} />
      <h2 className="adm-h2">Monthly event search usage</h2>
      {serp.error ? <Failure error={serp.error} retry={serp.reload} /> : serp.data ? serp.data.length ? (
        <div className="adm-chart-grid">
          {serp.data.map((s) => (
            <Card pad key={s.key} className="adm-overview-card adm-accent-pink">
              <Meter label={`${s.key} (${s.month})${s.enabled ? "" : " · paused"}`} used={s.searches} limit={s.cap} unit="searches" />
              <p className="mdp-muted">Last sync {when(s.lastSyncAt)}</p>
            </Card>
          ))}
        </div>
      ) : <CompactEmpty>No event search source is set up. Add one in <Link className="adm-link" href="/admin/sources">Data sources</Link>.</CompactEmpty> : <Loading />}
      {open && <Drawer title={`Refresh run ${open.id.slice(-8)}`} onClose={() => setOpen(null)}><dl className="adm-dl"><dt>Status</dt><dd><Status value={open.status} /></dd><dt>Started</dt><dd>{when(open.startedAt)}</dd><dt>Finished</dt><dd>{when(open.finishedAt)}</dd></dl><h3>Error</h3><pre className="adm-pre">{open.error || "None"}</pre></Drawer>}
      {dialog}
    </section>
  );
}

// ───────────── Support ─────────────
type Ticket = { id: string; email: string; ip: string | null; name: string; subject: string; message: string; status: string; assigneeId: string | null; notes: { at: string; by: string; text: string }[]; createdAt: string; updatedAt: string };
/** Masked sender email + IP; "Show contact details" calls the audited reveal endpoint once. */
function TicketContact({ id, email, ip, subject }: { id: string; email: string; ip?: string | null; subject: string }) {
  const [full, setFull] = useState<{ email: string; ip: string | null } | null>(null);
  const [err, setErr] = useState("");
  return (
    <dl className="adm-dl">
      <dt>Email</dt>
      <dd>{full ? <a href={`mailto:${full.email}?subject=${encodeURIComponent("Re: " + subject)}`}>{full.email}</a> : <span className="adm-masked__v">{email}</span>}</dd>
      <dt>IP</dt><dd>{full ? full.ip || "—" : <span className="adm-masked__v">{ip || "—"}</span>}</dd>
      {!full && <><dt /><dd><Button size="sm" onClick={() => adminPost<{ email: string; ip: string | null }>(`console/support/${id}/reveal`, {}).then(setFull).catch((e: Error) => setErr(e.message))}>Show contact details (audited)</Button>{err && <span className="mdp-error"> {err}</span>}</dd></>}
    </dl>
  );
}

export function AdminSupport() {
  const confirm=usePrompt();
  const list = useList<Ticket>("console/support", { status: "OPEN" });
  const [open, setOpen] = useState<Ticket | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const counts = (list.data?.counts ?? {}) as Record<string, number>;
  async function update(t: Ticket, data: Record<string, unknown>) {
    const action=data.assignToMe ? "Assign ticket to me" : data.status==="CLOSED" ? "Close ticket" : data.status==="OPEN" ? "Reopen ticket" : "Add note";
    if (!(await confirm({title:action+"?",message:t.subject,confirmLabel:action}))) return;
    setErr("");
    try {
      const r = await api<Ticket>(`console/support/${t.id}/update`, { note, ...data });
      setNote("");
      setOpen(r);
      list.reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <section>
      <Head title="Support tickets" sub="Messages sent through Help and contact. Reply by e-mail, add a note for other staff, then close the ticket." accent="amber" />
      <div className="adm-kpi-grid">
        <Kpi accent="orange" label="Open tickets" value={counts.OPEN ?? 0} tone={counts.OPEN ? "warn" : "ok"} />
        <Kpi accent="blue" label="Pending tickets" value={counts.PENDING ?? 0} />
        <Kpi accent="green" label="Closed tickets" value={counts.CLOSED ?? 0} />
      </div>
      <Toolbar>
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["OPEN", `Open (${counts.OPEN ?? 0})`], ["PENDING", `Pending (${counts.PENDING ?? 0})`], ["CLOSED", `Closed (${counts.CLOSED ?? 0})`], ["", "All"]]} />
        <Search label="Search tickets" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
      </Toolbar>
      <ListBody details={false} state={list} caption="Tickets" cols={["Received", "From", "Subject", "Status", "Actions"]} empty="No tickets match these filters."
        row={(t) => (
          <tr key={t.id}>
            <td data-sort={t.createdAt ?? ""}>{when(t.createdAt)}</td>
            <td><span className="adm-identity"><Monogram label={t.name || t.email || "Anonymous"} /><span><strong>{t.name || "—"}</strong><br /><Masked value={t.email} label="email" /></span></span></td>
            <td>{t.subject}</td>
            <td><Status value={t.status} /></td>
            <td><Button size="sm" onClick={() => { setNote(""); setOpen(t); }} aria-label={`View ticket: ${t.subject}`}>View</Button></td>
          </tr>
        )} />
      {open && (
        <Drawer title={open.subject} onClose={() => setOpen(null)}>
          <p><strong>{open.name || "Anonymous"}</strong> · {when(open.createdAt)}</p>
          <TicketContact id={open.id} email={open.email} ip={open.ip} subject={open.subject} />
          <p className="mdp-muted">To reply, show the contact details and choose the address: your e-mail app opens with the subject filled in.</p>
          <pre className="adm-pre">{open.message}</pre>
          <h3>Notes</h3>
          <ul className="adm-timeline">{open.notes.length ? open.notes.map((n, i) => <li key={i}><time>{when(n.at)}</time> @{n.by}: {n.text}</li>) : <li className="mdp-muted">No notes yet.</li>}</ul>
          <label className="adm-field">Internal note<textarea rows={3} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="adm-actions adm-wrap">
            <Button size="sm" disabled={!note.trim()} onClick={() => update(open, {})}>Add note</Button>
            <Button size="sm" onClick={() => update(open, { assignToMe: true, status: "PENDING" })}>Assign to me</Button>
            {open.status !== "CLOSED" ? <Button size="sm" variant="primary" onClick={() => update(open, { status: "CLOSED" })}>Close ticket</Button> : <Button size="sm" onClick={() => update(open, { status: "OPEN" })}>Reopen</Button>}
          </div>
          {err && <p className="mdp-error" role="alert">{err}</p>}
        </Drawer>
      )}
    </section>
  );
}

// ───────────── Platform ─────────────
type Flag = { key: string; enabled: boolean; description: string; updatedAt: string };
export function AdminFlags() {
  const { data, error, reload } = useAdmin<{ rows: Flag[] }>("console/flags");
  const { ask, dialog } = useConfirm(reload);
  const [key, setKey] = useState("");
  const [desc, setDesc] = useState("");
  return (
    <section>
      <Head title="Feature flags" sub="Turn features on or off for the whole site. New flags start switched off; changes apply on the next page load." />
      <Card pad>
        <form className="adm-row-form" onSubmit={(e) => { e.preventDefault(); if (key.trim()) ask({ title: `Create flag ${key.trim()} (off)?`, path: "console/flags/set", body: { key: key.trim(), enabled: false, description: desc }, reason: "none", label: "Create" }); }}>
          <label>Key <input required pattern="[a-z0-9._-]+" title="Lower-case letters, digits, dots, dashes or underscores" value={key} placeholder="e.g. dating.video-calls" onChange={(e) => setKey(e.target.value.toLowerCase())} /></label>
          <label>Description <input value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <button className="mdp-btn mdp-primary">Add flag</button>
        </form>
      </Card>
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <Table caption="Flags" filterBy="State" head={["Flag", "Description", "State", "Updated", "Actions"]}>
          {data.rows.length ? data.rows.map((f) => (
            <tr key={f.key}><td><code>{f.key}</code></td><td>{f.description || "—"}</td><td><Status value={f.enabled ? "ON" : "OFF"} /></td><td data-sort={f.updatedAt ?? ""}>{when(f.updatedAt)}</td>
              <td className="adm-actions">
                <Button size="sm" variant={f.enabled ? "secondary" : "primary"} onClick={() => ask({ title: `Turn ${f.key} ${f.enabled ? "off" : "on"}?`, text: "Takes effect on the next request.", path: "console/flags/set", body: { key: f.key, enabled: !f.enabled }, reason: "none", danger: f.enabled, label: f.enabled ? "Turn off" : "Turn on" })}>{f.enabled ? "Turn off" : "Turn on"}</Button>
                <Button size="sm" className="ui-btn--danger" onClick={() => ask({ title: `Delete flag ${f.key}?`, text: "Code reading it falls back to its default.", path: `console/flags/${f.key}/delete`, danger: true, reason: "none", label: "Delete" })}>Delete</Button>
              </td></tr>
          )) : <tr><td colSpan={5} className="adm-empty-cell"><Empty title="No feature flags yet">Add one above. A new flag starts switched off.</Empty></td></tr>}
        </Table>
      )}
      {dialog}
    </section>
  );
}

type Ann = { current: { text: string; since: string } | null; history: { id: string; action: string; detail: string; createdAt: string; actor: { username: string } | null }[] };
export function AdminAnnouncements() {
  const { data, error, reload } = useAdmin<Ann>("console/announcements");
  const { ask, dialog } = useConfirm(reload);
  const [text, setText] = useState("");
  if (error) return <Failure error={error} retry={reload} />;
  if (!data) return <Loading />;
  return (
    <section>
      <Head title="Announcements" sub="A banner shown site-wide to every visitor (cached up to 5 minutes per tab)." accent="orange" />
      <Card pad className="adm-overview-card adm-accent-orange">
        <div className="adm-card-head">
          <div className="adm-card-head__title">
            <span className="adm-card-tile" aria-hidden="true"><Megaphone size={18} /></span>
            <h2>Current live banner</h2>
          </div>
          <Status value={data.current ? "LIVE" : "OFF"} />
        </div>
        {data.current ? (
          <>
            <p className="adm-banner-preview" role="note">{data.current.text}</p>
            <p className="mdp-muted">Live since {when(data.current.since)}</p>
            <Button size="sm" onClick={() => ask({ title: "End the announcement?", path: "console/announcements/end", reason: "none", danger: true, label: "End" })}>End announcement</Button>
          </>
        ) : <CompactEmpty>No announcement is live right now.</CompactEmpty>}
      </Card>
      <Card pad>
        <label className="adm-field">New announcement (replaces the live one)<textarea rows={2} maxLength={300} value={text} aria-describedby="ann-count" onChange={(e) => setText(e.target.value)} /></label>
        <small id="ann-count" className="mdp-muted adm-block">{300 - text.length} of 300 characters left</small>
        <Button variant="primary" size="sm" disabled={text.trim().length < 3} onClick={() => ask({ title: "Publish this banner site-wide?", text: text, path: "console/announcements/create", body: { text }, reason: "none", label: "Publish" })}>Publish</Button>
      </Card>
      <h2 className="adm-h2">History</h2>
      <Table caption="Announcement history" filterBy="Action" head={["When","Action","Staff","Details"]}>{data.history.map(h=><tr key={h.id}><td data-sort={h.createdAt ?? ""}>{when(h.createdAt)}</td><td>{actionWords(h.action)}</td><td>@{h.actor?.username ?? "system"}</td><td>{h.detail}</td></tr>)}</Table>
      {dialog}
    </section>
  );
}

const SEVERITY: Record<string, string> = { SEV1: "Critical (SEV1)", SEV2: "Major (SEV2)", SEV3: "Minor (SEV3)" };
type Incident = { id: string; title: string; severity: string; status: string; summary: string; updates: { at: string; by: string; status: string; text: string }[]; createdAt: string; resolvedAt: string | null };
export function AdminIncidents() {
  const list = useList<Incident>("console/incidents", { status: "open" });
  const { ask, dialog } = useConfirm(list.reload);
  const [open, setOpen] = useState<Incident | null>(null);
  const [form, setForm] = useState({ title: "", severity: "SEV3", summary: "" });
  const [upd, setUpd] = useState({ status: "IDENTIFIED", text: "" });
  return (
    <section>
      <Head title="Incidents" sub="Record an outage or problem, post updates while it is fixed, and resolve it. Opening one alerts the security channel." />
      <Card pad>
        <form className="adm-row-form" onSubmit={(e) => { e.preventDefault(); ask({ title: `Open a ${SEVERITY[form.severity] ?? form.severity} incident?`, text: form.title, path: "console/incidents/open", body: form, reason: "none", danger: form.severity === "SEV1", label: "Open incident" }); }}>
          <label>Title <input value={form.title} required minLength={3} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <Select label="Severity" value={form.severity} onChange={(v) => setForm({ ...form, severity: v })} options={[["SEV1", SEVERITY.SEV1], ["SEV2", SEVERITY.SEV2], ["SEV3", SEVERITY.SEV3]]} />
          <label>Summary <input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></label>
          <button className="mdp-btn mdp-primary">Open incident</button>
        </form>
      </Card>
      <Toolbar><Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["open", "Open"], ["RESOLVED", "Resolved"], ["", "All"]]} /></Toolbar>
      <ListBody details={false} search state={list} caption="Incidents" cols={["Opened", "Severity", "Title", "Status", "Resolved", "Actions"]} empty="No incidents match these filters."
        row={(i) => <tr key={i.id}><td data-sort={i.createdAt ?? ""}>{when(i.createdAt)}</td><td><span className={`mdp-badge adm-st adm-st-${i.severity.toLowerCase()}`}>{SEVERITY[i.severity] ?? i.severity}</span></td><td>{i.title}</td><td><Status value={i.status} /></td><td data-sort={i.resolvedAt ?? ""}>{when(i.resolvedAt)}</td><td><Button size="sm" onClick={() => setOpen(i)} aria-label={`View incident: ${i.title}`}>View</Button></td></tr>} />
      {open && (
        <Drawer title={`${open.severity}: ${open.title}`} onClose={() => setOpen(null)}>
          <p><Status value={open.status} /> Opened {when(open.createdAt)}{open.resolvedAt && ` · resolved ${when(open.resolvedAt)}`}</p>
          {open.summary && <p>{open.summary}</p>}
          <h3>Updates</h3>
          <ul className="adm-timeline">{!open.updates.length && <li>No updates yet.</li>}{open.updates.map((u, n) => <li key={n}><time>{when(u.at)}</time> <Status value={u.status} /> @{u.by}: {u.text}</li>)}</ul>
          {open.status !== "RESOLVED" && (
            <>
              <Select label="New status" value={upd.status} onChange={(v) => setUpd({ ...upd, status: v })} options={[["INVESTIGATING", "Investigating"], ["IDENTIFIED", "Identified"], ["MONITORING", "Monitoring"], ["RESOLVED", "Resolved"]]} />
              <label className="adm-field">Update<textarea rows={3} value={upd.text} onChange={(e) => setUpd({ ...upd, text: e.target.value })} /></label>
              <Button size="sm" variant="primary" disabled={upd.text.trim().length < 2} onClick={() => { ask({ title: upd.status === "RESOLVED" ? "Resolve this incident?" : "Post this update?", path: `console/incidents/${open.id}/update`, body: upd, reason: "none", label: "Post" }); setOpen(null); }}>Post update</Button>
            </>
          )}
        </Drawer>
      )}
      {dialog}
    </section>
  );
}

type Integration = { key: string; name: string; ok: boolean; detail: string };
export function AdminIntegrationsV3() {
  const { data, error, reload } = useAdmin<{ rows: Integration[] }>("console/integrations");
  return (
    <section>
      <Head title="Integrations" sub="Connection status only. Secrets stay in Infisical and never reach the browser." />
      <Table caption="Integrations" filterBy="Status" head={["Service","Status","Connection details"]}>
        {error || !data?.rows.length ? <tr><td colSpan={3} className="adm-empty-cell">
          {error ? <Failure error={error} retry={reload}/> : !data ? <Loading/> : <Empty title="No integrations listed"><button className="adm-link" onClick={reload}>Refresh</button></Empty>}
        </td></tr> : data.rows.map(i=><tr key={i.key}>
          <td><span className="adm-identity"><Monogram label={i.name} shape="square" /><strong>{i.name}</strong></span></td><td><Status value={i.ok ? "CONNECTED" : "NOT_CONFIGURED"}/></td><td>{i.detail}</td>
        </tr>)}
      </Table>
      {/* Slot: Slack (/mdp) link-code panel, owned by the Slack agent (./slack-link.tsx). */}
      <div className="adm-slot" id="slack-link">
        <SlackLinkPanel />
      </div>
    </section>
  );
}

export function AdminUsage() {
  const { data, error, reload } = useAdmin<{ rows: { name: string; used: number; limit: number; unit: string; pct: number }[] }>("console/usage");
  return (
    <section>
      <Head title="Usage and limits" sub="How much of each monthly or storage limit is used. Staff are alerted in the costs channel at 70% and again at 90%." />
      <Table caption="Usage and limits" head={["What is measured","Used","Limit","Share used"]}>
        {error || !data?.rows.length ? <tr><td colSpan={4} className="adm-empty-cell">
          {error ? <Failure error={error} retry={reload}/> : !data ? <Loading/> : <Empty title="No limits reported"><button className="adm-link" onClick={reload}>Refresh</button></Empty>}
        </td></tr> : data.rows.map(u=><tr key={u.name}>
          <td><span className="adm-identity"><Monogram label={u.name} shape="square" /><strong>{u.name}</strong></span></td><td>{u.used.toLocaleString("en-GB")} {u.unit}</td><td>{u.limit.toLocaleString("en-GB")} {u.unit}</td>
          <td data-text={`${u.pct}%`}><Meter label={u.name} used={u.used} limit={u.limit} unit={u.unit}/></td>
        </tr>)}
      </Table>
    </section>
  );
}

export function AdminSeoV3() {
  const { data, error, reload } = useAdmin<{ report: Record<string, string | number>; gsc: string }>("console/seo");
  return (
    <section>
      <Head title="Search visibility" sub="How search engines find public pages: the sitemap, instant page updates (IndexNow) and the search engine's own console.">
        {data && <a className="mdp-btn adm-sm" href={data.gsc} target="_blank" rel="noreferrer">Open Search Console</a>}
      </Head>
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <Card pad className="adm-overview-card adm-accent-blue">
          {!Object.keys(data.report).length ? (
            <CompactEmpty>No search data. <button className="adm-link" onClick={reload}>Refresh</button></CompactEmpty>
          ) : (
            <div className="adm-stat-tiles">
              {Object.entries(data.report).filter(([k]) => k !== "sections").map(([k, v]) => (
                <div className="adm-stat-tile" key={k}>
                  <span>{k.charAt(0).toUpperCase() + k.slice(1)}</span>
                  <strong>{typeof v === "number" ? v.toLocaleString("en-GB") : v.charAt(0).toUpperCase() + v.slice(1)}</strong>
                </div>
              ))}
            </div>
          )}
          {/missing/i.test(String(data.report["IndexNow key"] ?? "")) && (
            <p className="adm-note">Instant page updates are off until an IndexNow key is set on the server. Until then, search engines find new pages through the sitemap only.</p>
          )}
          {data.report.sections && (
            <>
              <h2 className="adm-h2">Sitemap files by section</h2>
              <ul className="adm-tags">
                {String(data.report.sections).split(", ").map((x) => {
                  const [, name, n] = /^(.*) (\d+)$/.exec(x) ?? [, x, ""];
                  return <li key={x}>{words(name ?? x)} <strong>{n}</strong></li>;
                })}
              </ul>
            </>
          )}
          <div className="adm-actions">
            <a className="mdp-btn adm-sm" href="/sitemap.xml" target="_blank" rel="noreferrer">Open the sitemap</a>
            <a className="mdp-btn adm-sm" href="/robots.txt" target="_blank" rel="noreferrer">Open robots.txt</a>
          </div>
        </Card>
      )}
    </section>
  );
}

// ───────────── Compliance ─────────────
type AuditRow = { id: string; action: string; targetId: string; detail: string; createdAt: string; actor: { username: string; name: string } | null };
export function AdminAuditV3({ security = false }: { security?: boolean }) {
  const list = useList<AuditRow>(security ? "console/security" : "console/audit");
  return (
    <section>
      <Head title={security ? "Security events" : "Audit log"} sub={security ? "Role and staff changes, suspensions, sign-outs, flag changes, refunds, Slack links and refusals." : "Every admin action, from the console and from Slack /mdp."} />
      <Toolbar>
        <Search label="Search action, target or detail" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        {!security && <Search label="Actor username" value={list.params.actor ?? ""} onChange={(v) => list.set("actor", v)} />}
        {!security && <Select label="Area" value={list.params.action ?? ""} onChange={(v) => list.set("action", v)} options={[["", "All areas"], ["admin.user", "Users"], ["admin.creator", "Creators"], ["admin.report", "Reports"], ["admin.event", "Events"], ["admin.community", "Communities"], ["admin.post", "Posts"], ["admin.billing", "Billing"], ["admin.flag", "Flags"], ["admin.incident", "Incidents"], ["admin.ticket", "Support"], ["admin.source", "Sources"], ["admin.job", "Jobs"], ["slack.", "Slack"]]} />}
      </Toolbar>
      <ListBody state={list} caption={security ? "Security events" : "Audit log"} cols={["When", "Actor", "Action", "Target", "Detail"]} empty="Nothing recorded."
        row={(r) => <tr key={r.id}><td data-sort={r.createdAt ?? ""}>{when(r.createdAt)}</td><td><span className="adm-identity"><Monogram label={r.actor?.username ?? "system"} /><span>{r.actor ? `@${r.actor.username}` : "system"}</span></span></td><td><span title={r.action}>{actionWords(r.action)}</span></td><td><code className="adm-clip">{r.targetId}</code></td><td><div className="adm-clip">{r.detail}</div></td></tr>} />
    </section>
  );
}
