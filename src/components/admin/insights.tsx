"use client";
import Link from "next/link";
// Analytics, SEO, categories, platform configuration and audit log (creator-admin agent).
import { useState } from "react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/client";
import type { Growth } from "@/lib/analytics/growth";
import { actionWords, Can, CompactEmpty, Donut, Empty, Failure, Filter, Head, Kpi, Loading, Table, shortDay, useAdmin, when, usePerms, words } from "./kit";

type Analytics = {
  days: number;
  usersPerDay: { day: string; count: number }[];
  eventsByCity: { name: string; count: number }[];
  rsvpsByStatus: Record<string, number>;
  outingsByStatus: Record<string, number>;
  totals: Record<string, number>;
  matches: { note: string; href: string };
};

function Bars({ rows, label }: { rows: { key: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <CompactEmpty>No data in this period.</CompactEmpty>;
  return (
    <ul className="adm-bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key}>
          <span className="adm-bar-label">{r.key}</span>
          <span className="adm-bar-track" aria-hidden="true">
            <span className="adm-bar" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="adm-bar-value">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

const cohortLabels = {
  title: "Next-week Home visits",
  description: "Grouped by first opted-in Home visit, Monday UTC. Only current participants count.",
  partial: "Still collecting",
  empty: "No opted-in visits in this period.",
  setup: "Product analytics is not set up yet.",
  pending: "Product analytics is set up · delivery not confirmed yet",
};
type GateStats = {
  configured: boolean;
  cohorts: { week: string; members: number; returns: number; partial: boolean }[];
  totals: { shown: number; started: number; completed: number; promptShown: number; promptClicked: number };
  byAction: { action: string; shown: number; started: number; completed: number; conversion: number }[];
  byMethod: { method: string; count: number }[];
  perDay: { day: string; shown: number; completed: number }[];
};
/** Sign-up gate funnel (src/lib/auth-gate): gate shown -> sign-up started -> action completed after sign-in. */
function GateFunnel({ days }: { days: string }) {
  const { data, error, loading, reload } = useAdmin<GateStats>(`gate-events/stats?days=${days}`);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "–");
  return (
    <div className="mdp-card adm-report" id="an-gate">
      <h2>Sign-up gate</h2>
      <p className="mdp-muted">Signed-out visitors who tried an action. Completed = signed in and the action was finished on return.</p>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : data && !data.totals.shown && !data.totals.promptShown && !data.cohorts.length ? (
        <CompactEmpty>No signed-out visitor met the sign-up gate in this period. {data.configured ? cohortLabels.pending : cohortLabels.setup}</CompactEmpty>
      ) : data && (
        <>
          <div className="adm-kpi-grid">
            {([["Gate shown", data.totals.shown, "blue"], ["Sign-up started", data.totals.started, "purple"], ["Completed", data.totals.completed, "green"], ["Conversion", pct(data.totals.completed, data.totals.shown), "teal"], ["Join prompts shown", data.totals.promptShown, "orange"], ["Join prompt clicks", data.totals.promptClicked, "pink"]] as const).map(([k, v, accent]) => (
              <Kpi key={k} accent={accent} label={k} value={typeof v === "number" ? v.toLocaleString("en-GB") : v} />
            ))}
          </div>
          <h3>{cohortLabels.title}</h3>
          <p>{cohortLabels.description}</p>
          {data.cohorts.map(row => (
            <p key={row.week}>
              {row.week} <meter aria-label={row.week} value={row.returns} max={row.members} />{" "}
              {row.returns} / {row.members} ({pct(row.returns, row.members)})
              {row.partial && " · " + cohortLabels.partial}
            </p>
          ))}
          {!data.cohorts.length && <CompactEmpty>{cohortLabels.empty}</CompactEmpty>}
          <p className="mdp-muted">{data.configured ? cohortLabels.pending : cohortLabels.setup}</p>
          {!data.byAction.length ? (
            <CompactEmpty>No gate impressions in this period.</CompactEmpty>
          ) : (
            <Table caption="Gate funnel by action" head={["Action", "Shown", "Started", "Completed", "Conversion"]}>
              {data.byAction.map((r) => (
                <tr key={r.action}>
                  <td>{actionWords(r.action)}</td>
                  <td>{r.shown}</td>
                  <td>{r.started} <span className="mdp-muted">({pct(r.started, r.shown)})</span></td>
                  <td>{r.completed}</td>
                  <td>{r.conversion}%</td>
                </tr>
              ))}
            </Table>
          )}
          <div className="adm-two">
            <div><h3>Sign-up method</h3><Bars label="Sign-up starts by method" rows={data.byMethod.map((m) => ({ key: words(m.method), value: m.count }))} /></div>
            <div><h3>Completed per day</h3><Bars label="Completed per day" rows={data.perDay.map((d) => ({ key: shortDay(d.day), value: d.completed }))} /></div>
          </div>
        </>
      )}
    </div>
  );
}

const share = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "No data yet");
const kept = (v: number | null, size: number) => (v === null ? "Not yet" : size ? `${v} (${share(v, size)})` : "–");
/** Founder Growth view (src/lib/analytics/growth.ts): real counts from this database, staff excluded. */
function GrowthCard() {
  const { data, error, loading, reload } = useAdmin<Growth>("analytics/growth");
  return (
    <div className="mdp-card adm-report" id="an-growth">
      <h2>Growth</h2>
      <p className="mdp-muted">Counted from this platform&apos;s own records; nothing is estimated. Staff accounts are left out. Days and weeks are UTC.</p>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : data && (
        <>
          <div className="adm-kpi-grid">
            <Kpi accent="blue" label="Sign-ups, 30 days" value={data.signupsDaily.reduce((n, d) => n + d.count, 0).toLocaleString("en-GB")} />
            <Kpi accent="green" label={`Activation (first RSVP or outing), sign-ups of ${data.activation.windowDays} days`} value={share(data.activation.activated, data.activation.signups)} hint={`${data.activation.activated} of ${data.activation.signups}`} />
            <Kpi accent="purple" label="Visits, 30 days" value={data.funnel.visits.toLocaleString("en-GB")} />
            <Kpi accent="orange" label="Support requests, 30 days" value={data.support.requests.toLocaleString("en-GB")} />
            <Kpi accent="teal" label="Paid conversions, 90 days" value={data.subscriptions.converted.toLocaleString("en-GB")} hint="Billing is off in production" />
          </div>
          <h3>Funnel, last 30 days</h3>
          <Table caption="Funnel, last 30 days" head={["Step", "Count", "Of previous step"]} search={false} details={false}>
            {([["Visits (one per browser tab)", data.funnel.visits, null], ["Sign-ups (18+ confirmed)", data.funnel.signups, data.funnel.visits], ["Activated", data.funnel.activated, data.funnel.signups], ["Returning (members with return counts on)", data.funnel.returning, data.funnel.signups]] as const).map(([k, v, of]) => (
              <tr key={k}><td>{k}</td><td>{v}</td><td>{of === null ? "–" : share(v, of)}</td></tr>
            ))}
          </Table>
          <div className="adm-two">
            <div><h3>Sign-ups per day</h3><Bars label="Sign-ups per day" rows={data.signupsDaily.filter((d) => d.count).map((d) => ({ key: shortDay(d.day), value: d.count }))} /></div>
            <div><h3>Sign-ups per week</h3><Bars label="Sign-ups per week" rows={data.signupsWeekly.filter((w) => w.count).map((w) => ({ key: `Week of ${shortDay(w.week)}`, value: w.count }))} /></div>
          </div>
          <h3>Retention by sign-up week</h3>
          <p className="mdp-muted">Only members who turned on return counts in Settings are counted, because only their returns are recorded. Back after N days = a Home visit at least N days after signing up.</p>
          {data.cohorts.some((c) => c.size) ? (
            <Table caption="Retention by sign-up week" head={["Week starting", "Members", "After 1 day", "After 7 days", "After 30 days"]} search={false} details={false}>
              {data.cohorts.filter((c) => c.size).map((c) => (
                <tr key={c.week}><td>{shortDay(c.week)}</td><td>{c.size}</td><td>{kept(c.d1, c.size)}</td><td>{kept(c.d7, c.size)}</td><td>{kept(c.d30, c.size)}</td></tr>
              ))}
            </Table>
          ) : <CompactEmpty>No opted-in sign-ups in the last 12 weeks.</CompactEmpty>}
          <div className="adm-two">
            <div><h3>Features used, 30 days</h3>{data.features.length ? <Bars label="Feature use (people)" rows={data.features.map((f) => ({ key: words(f.feature), value: f.people }))} /> : <CompactEmpty>No feature use recorded yet.</CompactEmpty>}</div>
            <div><h3>Sign-up sources, 90 days</h3>{data.sources.length ? <Bars label="Sign-ups by source" rows={data.sources.map((r) => ({ key: r.source, value: r.signups }))} /> : <CompactEmpty>No sign-ups recorded yet.</CompactEmpty>}</div>
            <div><h3>Visits by referrer, 30 days</h3>{data.referrers.length ? <Bars label="Visits by referrer" rows={data.referrers.map((r) => ({ key: words(r.referrer), value: r.visits }))} /> : <CompactEmpty>No visits recorded yet.</CompactEmpty>}</div>
            <div><h3>Searches, 30 days</h3>{data.searches.length ? <Bars label="Searches by area" rows={data.searches.map((r) => ({ key: `${words(r.area)} (${r.empty} with no results)`, value: r.searches }))} /> : <CompactEmpty>No searches recorded yet.</CompactEmpty>}</div>
          </div>
          {data.campaigns.length > 0 && (
            <Table caption="Campaigns, 90 days" head={["Campaign", "Medium", "Sign-ups"]} search={false} details={false}>
              {data.campaigns.map((c) => <tr key={`${c.campaign}-${c.medium}`}><td>{c.campaign}</td><td>{c.medium ?? "–"}</td><td>{c.signups}</td></tr>)}
            </Table>
          )}
          <p className="mdp-muted">Integrations (90 days): {data.integrations.length ? data.integrations.map((i) => `${words(i.integration)} ${i.events}`).join(", ") : "none recorded"}. Subscriptions (90 days): {data.subscriptions.started} started, {data.subscriptions.converted} converted, {data.subscriptions.cancelled} cancelled.</p>
        </>
      )}
    </div>
  );
}

export function AdminAnalytics() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const { data, error, loading, reload } = useAdmin<Analytics>(`admin-v2/analytics?days=${days}`);
  return (
    <section>
      <Head banner title="Analytics" sub="Counted from this site's own records." />
      <div className="adm-toolbar">
        <Filter label="Period" value={days} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const} onChange={setDays} />
        <nav className="adm-jump" aria-label="Analytics sections">
          <a href="#an-activity">Activity</a><a href="#an-growth">Growth</a><a href="#an-gate">Sign-up gate</a><a href="#an-dating">Dating</a>
        </nav>
      </div>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : data && (
        <>
          <div className="adm-kpi-grid">
            {Object.entries(data.totals).map(([k, v], i) => (
              <Kpi key={k} accent={(["blue", "green", "purple", "orange", "teal", "pink"] as const)[i % 6]} label={k.charAt(0).toUpperCase() + k.slice(1)} value={v.toLocaleString("en-GB")} />
            ))}
          </div>
          <div className="adm-two" id="an-activity">
            <div className="mdp-card adm-overview-card adm-accent-blue"><h2>New users per day</h2><Bars label="New users per day" rows={data.usersPerDay.map((r) => ({ key: shortDay(r.day), value: r.count }))} /></div>
            <div className="mdp-card adm-overview-card adm-accent-teal"><h2>Upcoming events by city</h2><Bars label="Upcoming events by city" rows={data.eventsByCity.map((r) => ({ key: r.name, value: r.count }))} /></div>
            <Donut accent="purple" title={`RSVPs (${data.days} days)`} items={Object.entries(data.rsvpsByStatus).map(([label, value]) => ({ label: words(label), value }))} />
            <Donut accent="orange" title={`Go Together outings (${data.days} days)`} items={Object.entries(data.outingsByStatus).map(([label, value]) => ({ label: words(label), value }))} />
          </div>
          <GrowthCard />
          <GateFunnel days={days} />
          <div className="mdp-card adm-overview-card adm-accent-pink" id="an-dating"><h2>Dating matches</h2><p>Dating matches are counted in Dating safety. <Link className="adm-link" href={data.matches.href}>Open Dating safety</Link></p></div>
        </>
      )}
    </section>
  );
}

type Cat = { id: string; kind: string; slug: string; label: string; enabled: boolean; position: number };
export function AdminCategories() {
  const edit = usePerms().can("platform.manage");
  const confirm=useConfirm();
  const [kind, setKind] = useState<"EVENT" | "VENUE" | "COMMUNITY" | "GENRE">("EVENT");
  const { data, error, loading, reload } = useAdmin<{ rows: Cat[] }>(`admin-v2/categories?kind=${kind}`);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ slug: "", label: "" });
  async function act(path: string, payload: unknown, done: string) {
    if (!(await confirm({title:path.endsWith("/seed") ? "Seed default categories?" : "Save category changes?", confirmLabel:"Save"}))) return false;
    setBusy(true);
    setMsg("");
    try {
      await api(path, payload);
      setMsg(done);
      reload();
      return true;
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <Head title="Categories" sub="Staff list of categories, with names, order and on/off. Members still see the built-in categories; changes here do not yet reach member screens.">
        <Can p="platform.manage"><button className="mdp-btn mdp-primary" disabled={busy} onClick={() => act("admin-v2/categories/seed", {}, "Built-in categories added. Existing entries were kept.")}>Add built-in categories</button></Can>
      </Head>
      <Filter label="Kind" value={kind} options={[["EVENT", "Events"], ["VENUE", "Venues"], ["COMMUNITY", "Communities"], ["GENRE", "Music genres"]] as const} onChange={setKind} />
      {msg && <p role="status" className="adm-note">{msg}</p>}
      {edit && <form
        className="mdp-card adm-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          act("admin-v2/categories", { kind, slug: form.slug, label: form.label, position: data?.rows.length ?? 0 }, "Category added.").then(saved => saved && setForm({ slug: "", label: "" }));
        }}
      >
        <label>Short code (letters, digits, - or _)<input required pattern="[A-Za-z0-9_-]+" maxLength={40} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label>
        <label>Name<input required maxLength={80} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
        <button className="mdp-btn mdp-primary" disabled={busy}>Add {kind.toLowerCase()} category</button>
      </form>}
      <Table caption="Categories" filterBy="Enabled" head={["Short code", "Name", "Order", "Enabled"]}>
        {loading || error || !data?.rows.length ? <tr><td colSpan={4}>
          {loading ? <Loading/> : error ? <Failure error={error} retry={reload}/> :
            <Empty title={`No ${kind === "GENRE" ? "music genre" : kind.toLowerCase()} categories yet`}>{edit && "Add one above, or choose Add built-in categories to start from the standard list."}</Empty>}
        </td></tr> : data.rows.map(c=>(
            <tr key={c.id}>
              <td><code>{c.slug}</code></td>
              <td data-text={c.label}>{edit ? <CategoryLabel c={c} busy={busy} save={label=>act(`admin-v2/categories/${c.id}/update`, {label}, "Saved.")}/> : c.label}</td>
              <td data-text={String(c.position)}><input disabled={!edit} className="adm-num" aria-label={`Order for ${c.slug}`} key={c.position} type="number" min={0} max={1000} defaultValue={c.position} onBlur={e=>{
                const position=Number(e.target.value);
                e.currentTarget.value=String(c.position);
                if(position!==c.position) void act(`admin-v2/categories/${c.id}/update`,{position},"Saved.");
              }}/></td>
              <td data-text={c.enabled?"Enabled":"Disabled"}><label className="adm-toggle"><input type="checkbox" checked={c.enabled} disabled={busy || !edit} onChange={e=>act(`admin-v2/categories/${c.id}/update`,{enabled:e.target.checked},"Saved.")}/>{c.enabled?"Enabled":"Disabled"}</label></td>
            </tr>
          ))}
      </Table>
    </section>
  );
}
function CategoryLabel({c,save,busy}:{c:Cat;save:(label:string)=>void;busy:boolean}){
  const [label,setLabel]=useState(c.label);
  return <form className="adm-row-form" onSubmit={e=>{e.preventDefault(); save(label)}}>
    <input aria-label={`Label for ${c.slug}`} value={label} maxLength={80} onChange={e=>setLabel(e.target.value)}/>
    <button className="mdp-btn adm-sm" disabled={busy || label===c.label}>Save</button>
  </form>
}

type Setting = { key: string; help: string; value: unknown; updatedAt: string | null };
export function AdminConfig() {
  const { data, error, loading, reload } = useAdmin<{ keys: Setting[] }>("admin-v2/config");
  return (
    <section>
      <Head title="Platform configuration" sub="Rules for the whole site. Every change is in the audit log." />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
        !data?.keys.length ? <Empty>No settings available. <button className="adm-link" onClick={reload}>Refresh</button></Empty> : (
          <>
            <nav className="adm-jump" aria-label="Setting groups">
              {settingGroups(data.keys).map(([g]) => <a key={g.id} href={`#cfg-group-${g.id}`}>{g.title}</a>)}
            </nav>
            {settingGroups(data.keys).map(([g, keys]) => (
              <section key={g.id} aria-labelledby={`cfg-group-${g.id}`}>
                <h2 className="adm-h2" id={`cfg-group-${g.id}`}>{g.title}</h2>
                <div className="adm-settings">{keys.map((s) => <SettingEditor key={s.key} s={s} onSaved={reload} />)}</div>
              </section>
            ))}
          </>
        )
      )}
    </section>
  );
}
const GROUPS = [
  { id: "creators", title: "Creators and money", match: /^creator\./ },
  { id: "moderation", title: "Moderation and dating photos", match: /^(moderation|photos)\./ },
  { id: "listings", title: "Listings and search", match: /^(events|venues|seo)\./ },
  { id: "site", title: "Site banner", match: /^site\./ },
  { id: "alerts", title: "Staff alerts", match: /^slack\./ },
] as const;
/** Settings grouped by the job they belong to, in a fixed order; anything new lands in Other. */
export function settingGroups<T extends { key: string }>(keys: T[]): [{ id: string; title: string }, T[]][] {
  const out: [{ id: string; title: string }, T[]][] = GROUPS.map((g) => [g, keys.filter((k) => g.match.test(k.key))]);
  out.push([{ id: "other", title: "Other" }, keys.filter((k) => !GROUPS.some((g) => g.match.test(k.key)))]);
  return out.filter(([, list]) => list.length > 0);
}
type Field = { label: string; input: "switch" | "number" | "euros" | "lines" | "text"; unit?: string; fallback: string };
/** How each setting is named and entered. Its type and limits are enforced by src/lib/discovery/admin-config.ts. */
const FIELDS: Record<string, Field> = {
  "creator.platformFeePercent": { label: "Platform fee", input: "number", unit: "%", fallback: "20" },
  "creator.minPayoutCents": { label: "Smallest payout", input: "euros", unit: "€", fallback: "10" },
  "creator.requireManualApproval": { label: "Approve creators by hand", input: "switch", fallback: "" },
  "moderation.blockedTerms": { label: "Blocked words and phrases", input: "lines", fallback: "" },
  "moderation.autoHideReportThreshold": { label: "Reports before priority review", input: "number", unit: "reports", fallback: "0" },
  "photos.enabled": { label: "Local dating photo checks", input: "switch", fallback: "" },
  "photos.safe": { label: "Safe photo threshold", input: "number", unit: "%", fallback: "90" },
  "photos.priority": { label: "Priority review threshold", input: "number", unit: "%", fallback: "98" },
  "events.requireReview": { label: "Review new events first", input: "switch", fallback: "" },
  "venues.requireReview": { label: "Review new venues first", input: "switch", fallback: "on" },
  "seo.indexMinEvents": { label: "Events a city page needs for search engines", input: "number", unit: "events", fallback: "" },
  "site.maintenanceBanner": { label: "Site banner", input: "text", fallback: "" },
  "slack.eventsOff": { label: "Slack alerts switched off", input: "lines", fallback: "" },
  "slack.authFailureBurst": { label: "Slack: failed sign-ins before an alert", input: "number", unit: "in 10 min", fallback: "20" },
  "slack.signupSpikePerHour": { label: "Slack: sign-ups per hour before an alert", input: "number", unit: "per hour", fallback: "20" },
  "slack.userMilestoneStep": { label: "Slack: member milestone step", input: "number", unit: "members", fallback: "100" },
  "slack.errorBurst": { label: "Slack: server errors before paging", input: "number", unit: "in 10 min", fallback: "25" },
  "slack.aiFailureBurst": { label: "Slack: failed AI covers before an alert", input: "number", unit: "per fill", fallback: "5" },
  "slack.queueBacklog": { label: "Slack: waiting jobs before an alert", input: "number", unit: "jobs", fallback: "5" },
  "slack.costWarnPercent": { label: "Slack: usage warning level", input: "number", unit: "%", fallback: "70" },
  "slack.reportBacklog": { label: "Slack: open reports before an alert", input: "number", unit: "reports", fallback: "25" },
};
function SettingEditor({ s, onSaved }: { s: Setting; onSaved: () => void }) {
  if (s.key === "site.maintenanceBanner")
    return (
      <div className="mdp-card mdp-form adm-setting">
        <strong>Site banner</strong>
        <p className="mdp-muted adm-sub">{typeof s.value === "string" && s.value ? `Live now: “${s.value}”` : "No banner is live."}</p>
        <Link className="mdp-btn adm-sm" href="/admin/announcements">Change it in Announcements</Link>
      </div>
    );
  return <SettingForm s={s} onSaved={onSaved} />;
}
function SettingForm({ s, onSaved }: { s: Setting; onSaved: () => void }) {
  const f = FIELDS[s.key] ?? { label: s.key, input: "text" as const, fallback: "" };
  const show = (v: unknown) => (v == null ? "" : f.input === "lines" ? (v as string[]).join("\n") : f.input === "euros" ? String(Number(v) / 100) : String(v));
  const [text, setText] = useState(show(s.value));
  const [msg, setMsg] = useState<{ ok: boolean; text: string; undo?: unknown } | null>(null);
  const [busy, setBusy] = useState(false);
  const id = "cfg-" + s.key.replace(/\W/g, "-");
  /** Saves at once (the server checks type and limits and writes the audit row); the line after offers Undo. */
  async function save(value: unknown, undoing = false) {
    const before = s.value;
    setBusy(true);
    setMsg(null);
    try {
      await api("admin-v2/config", undoing && value === null ? { key: s.key, reset: true } : { key: s.key, value });
      if (undoing) setText(show(value));
      setMsg(undoing ? { ok: true, text: value === null ? "Back to the default." : "Changed back." } : { ok: true, text: "Saved for the whole site.", undo: before ?? null });
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.input === "lines") return void save([...new Set(text.split("\n").map((x) => x.trim()).filter(Boolean))]);
    if (f.input === "text") return void save(text.trim());
    void save(f.input === "euros" ? Math.round(Number(text) * 100) : Number(text));
  }
  const [short, list] = (s.help ?? "").split(/\s*Events:\s*/);
  const help = { short: list ? short.trim() : s.help, list: list ? list.replace(/\.$/, "") : "" };
  const status = msg && (
    <span role="status" className={msg.ok ? "adm-saved" : "mdp-error"}>
      {msg.text}
      {msg.undo !== undefined && <> <button type="button" className="adm-link" onClick={() => save(msg.undo, true)}>Undo</button></>}
    </span>
  );
  const about = (
    <div className="mdp-muted adm-sub" id={id + "-help"}>
      {help.short} {s.updatedAt ? `Last changed ${when(s.updatedAt)}.` : "Not changed yet, so the default applies."}
      {help.list && <details className="adm-more"><summary>Show the event names</summary>{help.list}</details>}
    </div>
  );
  if (f.input === "switch")
    return (
      <div className="mdp-card mdp-form adm-setting">
        <label htmlFor={id} className="adm-setting__switch">
          <strong>{f.label}</strong>
          <input id={id} type="checkbox" role="switch" className="adm-switch" aria-describedby={id + "-help"} checked={s.value == null ? f.fallback === "on" : s.value === true} disabled={busy} onChange={(e) => save(e.target.checked)} />
        </label>
        {about}
        {status}
      </div>
    );
  const numeric = f.input === "number" || f.input === "euros";
  return (
    <form className="mdp-card mdp-form adm-setting" onSubmit={submit}>
      <label htmlFor={id}><strong>{f.label}</strong></label>
      {about}
      {f.input === "lines" ? (
        <textarea id={id} rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={id + "-help"} placeholder="One word or phrase per line" />
      ) : (
        <span className="adm-setting__value">
          {f.unit === "€" && <span aria-hidden="true">€</span>}
          <input id={id} type={numeric ? "number" : "text"} min={numeric ? 0 : undefined} step={f.input === "euros" ? "0.01" : numeric ? 1 : undefined} maxLength={f.input === "text" ? 300 : undefined} required={numeric} value={text} placeholder={f.fallback} onChange={(e) => setText(e.target.value)} aria-describedby={id + "-help"} />
          {f.unit && f.unit !== "€" && <span>{f.unit}</span>}
        </span>
      )}
      <div className="adm-actions">
        <button className="mdp-btn mdp-primary" disabled={busy || text === show(s.value)}>{busy ? "Saving…" : "Save"}</button>
        {status}
      </div>
    </form>
  );
}
