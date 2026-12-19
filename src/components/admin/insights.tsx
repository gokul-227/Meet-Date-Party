"use client";
// Analytics, SEO, categories, platform configuration and audit log (creator-admin agent).
import { useState } from "react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/client";
import { CompactEmpty, Donut, Empty, Failure, Filter, Head, Kpi, Loading, Table, useAdmin, when } from "./kit";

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

type GateStats = {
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
    <div className="mdp-card">
      <h2>Sign-up gate</h2>
      <p className="mdp-muted">Signed-out visitors who tried an action. Completed = signed in and the action was finished on return.</p>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : data && (
        <>
          <div className="adm-kpi-grid">
            {([["Gate shown", data.totals.shown, "blue"], ["Sign-up started", data.totals.started, "purple"], ["Completed", data.totals.completed, "green"], ["Conversion", pct(data.totals.completed, data.totals.shown), "teal"], ["Join prompts shown", data.totals.promptShown, "orange"], ["Join prompt clicks", data.totals.promptClicked, "pink"]] as const).map(([k, v, accent]) => (
              <Kpi key={k} accent={accent} label={k} value={typeof v === "number" ? v.toLocaleString("en-GB") : v} />
            ))}
          </div>
          {!data.byAction.length ? (
            <Empty>No gate impressions in this period.</Empty>
          ) : (
            <Table caption="Gate funnel by action" head={["Action", "Shown", "Started", "Completed", "Conversion"]}>
              {data.byAction.map((r) => (
                <tr key={r.action}>
                  <td>{r.action}</td>
                  <td>{r.shown}</td>
                  <td>{r.started} <span className="mdp-muted">({pct(r.started, r.shown)})</span></td>
                  <td>{r.completed}</td>
                  <td>{r.conversion}%</td>
                </tr>
              ))}
            </Table>
          )}
          <div className="adm-two">
            <div><h3>Sign-up method</h3><Bars label="Sign-up starts by method" rows={data.byMethod.map((m) => ({ key: m.method, value: m.count }))} /></div>
            <div><h3>Completed per day</h3><Bars label="Completed per day" rows={data.perDay.map((d) => ({ key: d.day, value: d.completed }))} /></div>
          </div>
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
      <Head title="Analytics" sub="Social platform metrics. Dating metrics live in the separate dating database." />
      <Filter label="Period" value={days} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const} onChange={setDays} />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : data && (
        <>
          <div className="adm-kpi-grid">
            {Object.entries(data.totals).map(([k, v], i) => (
              <Kpi key={k} accent={(["blue", "green", "purple", "orange", "teal", "pink"] as const)[i % 6]} label={k.charAt(0).toUpperCase() + k.slice(1)} value={v.toLocaleString("en-GB")} />
            ))}
          </div>
          <div className="adm-two">
            <div className="mdp-card adm-overview-card adm-accent-blue"><h2>New users per day</h2><Bars label="New users per day" rows={data.usersPerDay.map((r) => ({ key: r.day, value: r.count }))} /></div>
            <div className="mdp-card adm-overview-card adm-accent-teal"><h2>Upcoming events by city</h2><Bars label="Upcoming events by city" rows={data.eventsByCity.map((r) => ({ key: r.name, value: r.count }))} /></div>
            <Donut accent="purple" title={`RSVPs (${data.days} days)`} items={Object.entries(data.rsvpsByStatus).map(([label, value]) => ({ label, value }))} />
            <Donut accent="orange" title={`Go Together outings (${data.days} days)`} items={Object.entries(data.outingsByStatus).map(([label, value]) => ({ label, value }))} />
          </div>
          <GateFunnel days={days} />
          <div className="mdp-card adm-overview-card adm-accent-pink"><h2>Matches</h2><p>{data.matches.note} <a href={data.matches.href}>Open dating admin</a></p></div>
        </>
      )}
    </section>
  );
}

type Cat = { id: string; kind: string; slug: string; label: string; enabled: boolean; position: number };
export function AdminCategories() {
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
      <Head title="Categories" sub="Enable, disable and relabel taxonomy entries. Defaults come from the built-in taxonomy.">
        <button className="mdp-btn mdp-primary" disabled={busy} onClick={() => act("admin-v2/categories/seed", {}, "Defaults seeded (existing entries kept).")}>Seed defaults</button>
      </Head>
      <Filter label="Kind" value={kind} options={[["EVENT", "Events"], ["VENUE", "Venues"], ["COMMUNITY", "Communities"], ["GENRE", "Music genres"]] as const} onChange={setKind} />
      {msg && <p role="status" className="adm-note">{msg}</p>}
      <form
        className="mdp-card adm-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          act("admin-v2/categories", { kind, slug: form.slug, label: form.label, position: data?.rows.length ?? 0 }, "Category added.").then(saved => saved && setForm({ slug: "", label: "" }));
        }}
      >
        <label>Slug<input required pattern="[A-Za-z0-9_-]+" maxLength={40} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label>
        <label>Label<input required maxLength={80} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
        <button className="mdp-btn mdp-primary" disabled={busy}>Add {kind.toLowerCase()} category</button>
      </form>
      <Table caption="Categories" filterBy="Enabled" head={["Slug", "Label", "Order", "Enabled"]}>
        {loading || error || !data?.rows.length ? <tr><td colSpan={4}>
          {loading ? <Loading/> : error ? <Failure error={error} retry={reload}/> :
            <Empty>No {kind.toLowerCase()} categories yet. Add one above or choose Seed defaults.</Empty>}
        </td></tr> : data.rows.map(c=>(
            <tr key={c.id}>
              <td><code>{c.slug}</code></td>
              <td data-text={c.label}><CategoryLabel c={c} busy={busy} save={label=>act(`admin-v2/categories/${c.id}/update`, {label}, "Saved.")}/></td>
              <td data-text={String(c.position)}><input className="adm-num" aria-label={`Order for ${c.slug}`} key={c.position} type="number" min={0} max={1000} defaultValue={c.position} onBlur={e=>{
                const position=Number(e.target.value);
                e.currentTarget.value=String(c.position);
                if(position!==c.position) void act(`admin-v2/categories/${c.id}/update`,{position},"Saved.");
              }}/></td>
              <td data-text={c.enabled?"Enabled":"Disabled"}><label className="adm-toggle"><input type="checkbox" checked={c.enabled} disabled={busy} onChange={e=>act(`admin-v2/categories/${c.id}/update`,{enabled:e.target.checked},"Saved.")}/>{c.enabled?"Enabled":"Disabled"}</label></td>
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
      <Head title="Platform configuration" sub="Allow-listed settings stored as JSON. Values are validated on the server." />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
        <div className="adm-settings">{!data?.keys.length && <Empty>No settings available. <button className="adm-link" onClick={reload}>Refresh</button></Empty>}{data?.keys.map((s) => <SettingEditor key={s.key} s={s} onSaved={reload} />)}</div>
      )}
    </section>
  );
}
/** Boolean settings get a plain switch; the label is what admins see in Platform › Configuration. */
const TOGGLES: Record<string, string> = { "creator.requireManualApproval": "Require manual creator approval" };
function SettingToggle({ s, onSaved }: { s: Setting; onSaved: () => void }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const on = s.value === true;
  const id = "cfg-" + s.key.replace(/\W/g, "-");
  const confirm=useConfirm();
  async function toggle(value: boolean) {
    if (!(await confirm({title:`Save changes to ${s.key}?`,confirmLabel:"Save"}))) return;
    setBusy(true);
    try {
      await api("admin-v2/config", { key: s.key, value });
      setMsg("Saved.");
      onSaved();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mdp-card mdp-form">
      <label htmlFor={id} className="adm-check"><input id={id} type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)} /> <strong>{TOGGLES[s.key]}</strong> <code>{s.key}</code></label>
      <p className="mdp-muted adm-sub">{s.help} {s.updatedAt ? `Last changed ${when(s.updatedAt)}.` : "Not set (default off)."}</p>
      {msg && <span role="status">{msg}</span>}
    </div>
  );
}
function SettingEditor({ s, onSaved }: { s: Setting; onSaved: () => void }) {
  if (s.key in TOGGLES) return <SettingToggle s={s} onSaved={onSaved} />;
  return <JsonSettingEditor s={s} onSaved={onSaved} />;
}
function JsonSettingEditor({ s, onSaved }: { s: Setting; onSaved: () => void }) {
  const [text, setText] = useState(s.value === null ? "" : JSON.stringify(s.value, null, 2));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const id = "cfg-" + s.key.replace(/\W/g, "-");
  const confirm=useConfirm();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      setMsg("Not valid JSON (strings need quotes, lists use [ ]).");
      return;
    }
    if (!(await confirm({title:`Save changes to ${s.key}?`,confirmLabel:"Save"}))) return;
    setBusy(true);
    try {
      await api("admin-v2/config", { key: s.key, value });
      setMsg("Saved.");
      onSaved();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="mdp-card mdp-form" onSubmit={save}>
      <label htmlFor={id}><code>{s.key}</code></label>
      <p className="mdp-muted adm-sub">{s.help} {s.updatedAt ? `Last changed ${when(s.updatedAt)}.` : "Not set (default applies)."}</p>
      <textarea id={id} rows={Math.min(8, Math.max(1, text.split("\n").length))} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="adm-code" />
      <div className="adm-actions">
        <button className="mdp-btn mdp-primary" disabled={busy || !text.trim()}>{busy ? "Saving…" : "Save"}</button>
        {msg && <span role="status">{msg}</span>}
      </div>
    </form>
  );
}

