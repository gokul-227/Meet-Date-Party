"use client";
// Dashboard, Data (refresh jobs, SerpApi), Support, Platform (flags, announcements, incidents, integrations,
// usage) and Compliance (audit log, security events).
import type { QueueRow } from "@/lib/admin/queue";
import { useConfirm as usePrompt } from "@/components/ui/confirm-dialog";
import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { api } from "@/lib/client";
import { AdminIntegrations as SlackLinkPanel } from "./slack-link";
import { Columns, Drawer, Failure, Head, Kpi, ListBody, Loading, Masked, Meter, Search, Select, Status, Table, Toolbar, adminPost, useAdmin, useConfirm, useList, when } from "./kit";

// ───────────── Dashboard ─────────────
type Kpis = { users: number; signupsToday: number; signups7d: number; dau: number; eventsLive: number; venues: number; communities: number; posts: number; creators: number; datingProfiles: number | null; activeSubscriptions: number; revenue30dCents: number; queues: { openReports: number; pendingCreators: number; openTickets: number; openIncidents: number } };
type Series = { day: string; n: number }[];
type Health = { db: { ok: boolean; ms: number }; deploy: { runningSha: string | null; recordedSha: string | null; at: string | null }; refresh: { id: string; status: string; startedAt: string; finishedAt: string | null; running: number } | null; usage: { name: string; used: number; limit: number; unit: string }[]; uptimeSeconds: number };

export function AdminDashboard() {
  const k = useAdmin<Kpis>("console/dashboard");
  const c = useAdmin<{ signups: Series; posts: Series; events: Series }>("console/dashboard/charts");
  const h = useAdmin<Health>("console/dashboard/health");
  const queue = useAdmin<{ rows: QueueRow[]; datingAvailable: boolean }>("console/queue?status=OPEN&take=4");
  const people = useAdmin<{ rows: {id:string; username:string; createdAt:string}[] }>("console/users?take=4");
  const imports = useAdmin<{ items: {id:string; source?:{name:string}; status:string; failed:number; createdAt:string}[] }>("admin-sources/jobs?page=1");
  const [api_, setApi] = useState<string>("");

  const d = k.data;
  return (
    <section>
      <Head title="Overview">
        <Button href="/admin/queue" variant="primary">Review reports</Button>
        <Button href="/admin/sources">Manage sources</Button>
        <Button size="sm" onClick={() => { queue.reload(); people.reload(); imports.reload(); k.reload(); c.reload(); h.reload(); fetch("/api/health").then((r) => setApi(`${r.status} ${r.ok ? "OK" : "DOWN"}`)).catch(() => setApi("unreachable")); }}>Refresh</Button>
      </Head>
      <div className="adm-chart-grid">
        <Card pad>
          <h2>Moderation queue</h2>
          {queue.error ? <Failure error={queue.error} retry={queue.reload}/> : !queue.data ? <Loading rows={3}/> : <>
            {!queue.data.datingAvailable && <p className="adm-note">Dating reports are unavailable.</p>}
            {queue.data.rows.length ? queue.data.rows.slice(0,4).map(r=><Link className="adm-preview" href={r.actionHref} key={r.key}><span>{r.reason || r.targetType}</span><small>{r.source}</small></Link>) : <p>No open reports from available sources.</p>}
          </>}
          <Link className="adm-link" href="/admin/queue">View queue</Link>
        </Card>
        <Card pad>
          <h2>Recent sign-ups</h2>
          {people.error ? <Failure error={people.error} retry={people.reload}/> : !people.data ? <Loading rows={3}/> : people.data.rows.length ? people.data.rows.slice(0,4).map(u=><div className="adm-preview" key={u.id}><span>@{u.username}</span><small>{when(u.createdAt)}</small></div>) : <p>No sign-ups yet.</p>}
          <Link className="adm-link" href="/admin/users">View people</Link>
        </Card>
        <Card pad>
          <h2>Import health</h2>
          {imports.error ? <Failure error={imports.error} retry={imports.reload}/> : !imports.data ? <Loading rows={3}/> : imports.data.items.length ? imports.data.items.slice(0,4).map(j=><Link className="adm-preview" key={j.id} href={`/admin/imports?job=${j.id}`}><span>{j.source?.name ?? when(j.createdAt)}{j.failed>0 && ` · ${j.failed} failed`}</span><Status value={j.status}/></Link>) : <p>No imports yet.</p>}
          <Link className="adm-link" href="/admin/imports">View import runs</Link>
        </Card>
      </div>
      {k.error ? <Failure error={k.error} retry={k.reload}/> : !d ? <Loading /> : (
        <>
          {/* Spec 9.1: only metrics with a verified definition and source (src/lib/admin/dashboard.ts kpis()).
              Not shown: "daily active" (sessions are never touched after sign-in, so it only counted sign-ins),
              dating profiles (separate database) and a combined revenue figure (mixed currencies; see Billing › Revenue). */}
          <div className="adm-kpi-grid adm-totals">
            <Kpi label="Registered accounts" value={d.users.toLocaleString("en-GB")} hint="Includes staff and suspended accounts" />
            <Kpi label="New accounts today" value={d.signupsToday} hint={`Created since 00:00 UTC · ${d.signups7d} in the last 7 days`} />
            <Kpi label="Sign-ins, last 24 h" value={d.dau} hint="Distinct users with a new session in 24 h" />
            <Kpi label="Creators" value={d.creators.toLocaleString("en-GB")} hint="Accounts with the creator role" />
            <Kpi label="Upcoming public events" value={d.eventsLive.toLocaleString("en-GB")} hint="Published, public, starting from now" />
            <Kpi label="Active venues" value={d.venues.toLocaleString("en-GB")} hint="Venues marked active" />
            <Kpi label="Communities" value={d.communities.toLocaleString("en-GB")} hint="Not removed by moderators" />
            <Kpi label="Posts" value={d.posts.toLocaleString("en-GB")} hint="Not removed by moderators" />
            <Kpi label="Active creator subscriptions" value={d.activeSubscriptions} hint="Subscriptions marked active" />
          </div>
          <h2 className="adm-h2">Alerts and pending work</h2>
          <div className="adm-kpi-grid">
            <Link href="/admin/queue"><Kpi label="Open reports (social + legacy)" hint="Report status OPEN · dating: see queue" value={d.queues.openReports} tone={d.queues.openReports ? "warn" : "ok"} /></Link>
            <Link href="/admin/creators"><Kpi label="Creators awaiting approval" value={d.queues.pendingCreators} tone={d.queues.pendingCreators ? "warn" : "ok"} /></Link>
            <Link href="/admin/support"><Kpi label="Open tickets" value={d.queues.openTickets} tone={d.queues.openTickets ? "warn" : "ok"} /></Link>
            <Link href="/admin/incidents"><Kpi label="Open incidents" value={d.queues.openIncidents} tone={d.queues.openIncidents ? "bad" : "ok"} /></Link>
          </div>
        </>
      )}
      <h2 className="adm-h2">Last 30 days</h2>
      {c.error ? <Failure error={c.error} retry={c.reload}/> : c.data ? (
        <div className="adm-chart-grid">
          <Columns title="Sign-ups" data={c.data.signups} />
          <Columns title="Posts" data={c.data.posts} />
          <Columns title="Events added" data={c.data.events} />
        </div>
      ) : <Loading />}
      <h2 className="adm-h2">System health</h2>
      {h.error ? <Failure error={h.error} retry={h.reload}/> : h.data ? (
        <div className="adm-two">
          <Card pad>
            <dl className="adm-dl">
              <dt>Database</dt><dd><Status value={h.data.db.ok ? "OK" : "DOWN"} /> {h.data.db.ms} ms</dd>
              <dt>/api/health</dt><dd>{api_ || <button className="mdp-btn adm-sm" onClick={() => fetch("/api/health").then((r) => setApi(`${r.status} ${r.ok ? "OK" : "DOWN"}`)).catch(() => setApi("unreachable"))}>Check</button>}</dd>
              <dt>Running SHA</dt><dd><code>{h.data.deploy.runningSha?.slice(0, 12) ?? "unknown"}</code></dd>
              <dt>Last deploy</dt><dd>{h.data.deploy.at ? `${when(h.data.deploy.at)} (${h.data.deploy.recordedSha?.slice(0, 7)})` : "—"}</dd>
              <dt>Refresh job</dt><dd>{h.data.refresh ? <><Status value={h.data.refresh.status} /> {when(h.data.refresh.startedAt)}</> : "never ran"}</dd>
              <dt>Process uptime</dt><dd>{Math.round(h.data.uptimeSeconds / 60)} min</dd>
            </dl>
          </Card>
          <Card pad>{!h.data.usage.length && <p>No usage limits reported.</p>}{h.data.usage.map((u) => <Meter key={u.name} label={u.name} used={u.used} limit={u.limit} unit={u.unit} />)}</Card>
        </div>
      ) : <Loading />}
    </section>
  );
}

// ───────────── Data: refresh job + SerpApi ─────────────
type Run = { id: string; status: string; trigger: string; startedAt: string; finishedAt: string | null; eventsDeleted: number; units: number; fetched: number; created: number; updated: number; failed: number; error: string };
export function AdminJobs() {
  const list = useList<Run>("console/jobs");
  const serp = useAdmin<{ key: string; enabled: boolean; month: string; searches: number; cap: number; lastSyncAt: string | null }[]>("console/serpapi");
  const { ask, dialog } = useConfirm(list.reload);
  const [open, setOpen] = useState<Run | null>(null);
  return (
    <section>
      <Head title="Background processing" sub="The refresh job: past-event cleanup and a time-boxed slice of source imports (every 2 hours).">
        <Button variant="primary" size="sm" onClick={() => ask({ title: "Run the refresh job now?", text: "Starts cleanup and an import slice in the background (up to 20 minutes).", path: "console/jobs/run", label: "Run now" })}>Run now</Button>
      </Head>
      <Toolbar><Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All runs"], ["RUNNING", "Running"], ["SUCCEEDED", "Succeeded"], ["PARTIAL", "Partial"], ["FAILED", "Failed"]]} /></Toolbar>
      <ListBody details={false} search state={list} caption="Refresh job runs" cols={["Started", "Trigger", "Status", "Deleted", "Units", "Fetched", "Created", "Updated", "Failed", ""]} empty="No runs yet."
        row={(r) => <tr key={r.id}><td data-sort={r.startedAt ?? ""}>{when(r.startedAt)}</td><td>{r.trigger || "—"}</td><td><Status value={r.status} /></td><td>{r.eventsDeleted}</td><td>{r.units}</td><td>{r.fetched}</td><td>{r.created}</td><td>{r.updated}</td><td>{r.failed}</td><td><Button size="sm" onClick={() => setOpen(r)}>Details</Button></td></tr>} />
      <h2 className="adm-h2">SerpApi monthly usage</h2>
      {serp.error ? <Failure error={serp.error} retry={serp.reload}/> : serp.data ? serp.data.length ? serp.data.map((s) => <Card pad key={s.key}><Meter label={`${s.key} (${s.month})${s.enabled ? "" : " · paused"}`} used={s.searches} limit={s.cap} unit="searches" /><p className="mdp-muted">Last sync {when(s.lastSyncAt)}</p></Card>) : <p className="mdp-muted">No SerpApi source configured.</p> : <Loading />}
      {open && <Drawer title={`Run ${open.id}`} onClose={() => setOpen(null)}><dl className="adm-dl"><dt>Status</dt><dd><Status value={open.status} /></dd><dt>Started</dt><dd>{when(open.startedAt)}</dd><dt>Finished</dt><dd>{when(open.finishedAt)}</dd></dl><h3>Error</h3><pre className="adm-pre">{open.error || "None"}</pre></Drawer>}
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
      <Head title="Ticket queue" sub="Reply by email and add an internal note here." />
      <Toolbar>
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["OPEN", `Open (${counts.OPEN ?? 0})`], ["PENDING", `Pending (${counts.PENDING ?? 0})`], ["CLOSED", `Closed (${counts.CLOSED ?? 0})`], ["", "All"]]} />
        <Search label="Search tickets" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
      </Toolbar>
      <ListBody details={false} state={list} caption="Tickets" cols={["Received", "From", "Subject", "Status", ""]} empty="No tickets match these filters."
        row={(t) => <tr key={t.id}><td data-sort={t.createdAt ?? ""}>{when(t.createdAt)}</td><td>{t.name || "—"}<br /><Masked value={t.email} label="email" /></td><td>{t.subject}</td><td><Status value={t.status} /></td><td><Button size="sm" onClick={() => { setNote(""); setOpen(t); }}>Open</Button></td></tr>} />
      {open && (
        <Drawer title={open.subject} onClose={() => setOpen(null)}>
          <p><strong>{open.name || "Anonymous"}</strong> · {when(open.createdAt)}</p>
          <TicketContact id={open.id} email={open.email} ip={open.ip} subject={open.subject} />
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
      <Head title="Feature flags" sub="Turn features on or off for the site." />
      <Card pad>
        <form className="adm-row-form" onSubmit={(e) => { e.preventDefault(); if (key.trim()) ask({ title: `Create flag ${key.trim()} (off)?`, path: "console/flags/set", body: { key: key.trim(), enabled: false, description: desc }, reason: "none", label: "Create" }); }}>
          <label>Key <input value={key} placeholder="e.g. dating.video-calls" onChange={(e) => setKey(e.target.value.toLowerCase())} /></label>
          <label>Description <input value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <button className="mdp-btn mdp-primary">Add flag</button>
        </form>
      </Card>
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <Table caption="Flags" filterBy="State" head={["Flag", "Description", "State", "Updated", ""]}>
          {data.rows.length ? data.rows.map((f) => (
            <tr key={f.key}><td><code>{f.key}</code></td><td>{f.description || "—"}</td><td><Status value={f.enabled ? "ON" : "OFF"} /></td><td data-sort={f.updatedAt ?? ""}>{when(f.updatedAt)}</td>
              <td className="adm-actions">
                <Button size="sm" variant={f.enabled ? "secondary" : "primary"} onClick={() => ask({ title: `Turn ${f.key} ${f.enabled ? "off" : "on"}?`, text: "Takes effect on the next request.", path: "console/flags/set", body: { key: f.key, enabled: !f.enabled }, reason: "none", danger: f.enabled, label: f.enabled ? "Turn off" : "Turn on" })}>{f.enabled ? "Turn off" : "Turn on"}</Button>
                <Button size="sm" onClick={() => ask({ title: `Delete flag ${f.key}?`, text: "Code reading it falls back to its default.", path: `console/flags/${f.key}/delete`, danger: true, reason: "none", label: "Delete" })}>Delete</Button>
              </td></tr>
          )) : <tr><td colSpan={5} className="mdp-muted">No flags yet.</td></tr>}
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
      <Head title="Announcements" sub="A banner shown site-wide to every visitor (cached up to 5 minutes per tab)." />
      <Card pad>
        {data.current ? (
          <>
            <p className="adm-banner-preview" role="note">{data.current.text}</p>
            <p className="mdp-muted">Live since {when(data.current.since)}</p>
            <Button size="sm" onClick={() => ask({ title: "End the announcement?", path: "console/announcements/end", reason: "none", danger: true, label: "End" })}>End announcement</Button>
          </>
        ) : <p className="mdp-muted">No announcement is live.</p>}
      </Card>
      <Card pad>
        <label className="adm-field">New announcement (replaces the live one, 300 characters)<textarea rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <Button variant="primary" size="sm" disabled={text.trim().length < 3} onClick={() => ask({ title: "Publish this banner site-wide?", text: text, path: "console/announcements/create", body: { text }, reason: "none", label: "Publish" })}>Publish</Button>
      </Card>
      <h2 className="adm-h2">History</h2>
      <Table caption="Announcement history" filterBy="Action" head={["When","Action","Staff","Details"]}>{data.history.map(h=><tr key={h.id}><td data-sort={h.createdAt ?? ""}>{when(h.createdAt)}</td><td>{h.action}</td><td>@{h.actor?.username ?? "system"}</td><td>{h.detail}</td></tr>)}</Table>
      {dialog}
    </section>
  );
}

type Incident = { id: string; title: string; severity: string; status: string; summary: string; updates: { at: string; by: string; status: string; text: string }[]; createdAt: string; resolvedAt: string | null };
export function AdminIncidents() {
  const list = useList<Incident>("console/incidents", { status: "open" });
  const { ask, dialog } = useConfirm(list.reload);
  const [open, setOpen] = useState<Incident | null>(null);
  const [form, setForm] = useState({ title: "", severity: "SEV3", summary: "" });
  const [upd, setUpd] = useState({ status: "IDENTIFIED", text: "" });
  return (
    <section>
      <Head title="Incidents" sub="Open, update and resolve incidents. Opening one alerts #security." />
      <Card pad>
        <form className="adm-row-form" onSubmit={(e) => { e.preventDefault(); ask({ title: `Open ${form.severity} incident?`, text: form.title, path: "console/incidents/open", body: form, reason: "none", danger: form.severity === "SEV1", label: "Open incident" }); }}>
          <label>Title <input value={form.title} required minLength={3} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <Select label="Severity" value={form.severity} onChange={(v) => setForm({ ...form, severity: v })} options={[["SEV1", "SEV1 critical"], ["SEV2", "SEV2 major"], ["SEV3", "SEV3 minor"]]} />
          <label>Summary <input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></label>
          <button className="mdp-btn mdp-primary">Open incident</button>
        </form>
      </Card>
      <Toolbar><Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["open", "Open"], ["RESOLVED", "Resolved"], ["", "All"]]} /></Toolbar>
      <ListBody details={false} search state={list} caption="Incidents" cols={["Opened", "Severity", "Title", "Status", "Resolved", ""]} empty="No incidents match these filters."
        row={(i) => <tr key={i.id}><td data-sort={i.createdAt ?? ""}>{when(i.createdAt)}</td><td><Status value={i.severity} /></td><td>{i.title}</td><td><Status value={i.status} /></td><td data-sort={i.resolvedAt ?? ""}>{when(i.resolvedAt)}</td><td><Button size="sm" onClick={() => setOpen(i)}>Open</Button></td></tr>} />
      {open && (
        <Drawer title={`${open.severity}: ${open.title}`} onClose={() => setOpen(null)}>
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
        {error || !data?.rows.length ? <tr><td colSpan={3}>
          {error ? <Failure error={error} retry={reload}/> : !data ? <Loading/> : <p>No integrations listed. <button className="adm-link" onClick={reload}>Refresh</button></p>}
        </td></tr> : data.rows.map(i=><tr key={i.key}>
          <td>{i.name}</td><td><Status value={i.ok ? "CONNECTED" : "NOT_CONFIGURED"}/></td><td>{i.detail}</td>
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
      <Head title="Usage & limits" sub="Free-tier headroom. Alerts post to #costs at 70% and 90%." />
      <Table caption="Usage and limits" head={["Service","Used","Limit","Usage"]}>
        {error || !data?.rows.length ? <tr><td colSpan={4}>
          {error ? <Failure error={error} retry={reload}/> : !data ? <Loading/> : <p>No limits reported. <button className="adm-link" onClick={reload}>Refresh</button></p>}
        </td></tr> : data.rows.map(u=><tr key={u.name}>
          <td>{u.name}</td><td>{u.used} {u.unit}</td><td>{u.limit} {u.unit}</td>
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
      <Head title="Google search" sub="Sitemaps, IndexNow and Search Console.">
        {data && <a className="mdp-btn adm-sm" href={data.gsc} target="_blank" rel="noreferrer">Open Search Console</a>}
      </Head>
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <Card pad>{!Object.keys(data.report).length && <p>No search data. <button className="adm-link" onClick={reload}>Refresh</button></p>}<dl className="adm-dl">{Object.entries(data.report).map(([k, v]) => <div className="adm-dl-row" key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>
          <p><a href="/sitemap.xml" target="_blank" rel="noreferrer">sitemap.xml</a> · <a href="/robots.txt" target="_blank" rel="noreferrer">robots.txt</a></p></Card>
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
        row={(r) => <tr key={r.id}><td data-sort={r.createdAt ?? ""}>{when(r.createdAt)}</td><td>{r.actor ? `@${r.actor.username}` : "system"}</td><td><code>{r.action}</code></td><td><code className="adm-clip">{r.targetId}</code></td><td className="adm-clip">{r.detail}</td></tr>} />
    </section>
  );
}
