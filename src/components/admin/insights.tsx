"use client";
// Analytics, SEO, categories, platform configuration and audit log (creator-admin agent).
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import { Empty, Failure, Filter, Head, Loading, Search, Status, Table, useAdmin, when } from "./kit";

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
  if (!rows.length) return <p className="mdp-muted">No data in this period.</p>;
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
          <div className="adm-kpis">
            {([["Gate shown", data.totals.shown], ["Sign-up started", data.totals.started], ["Completed", data.totals.completed], ["Conversion", pct(data.totals.completed, data.totals.shown)], ["Join prompts shown", data.totals.promptShown], ["Join prompt clicks", data.totals.promptClicked]] as const).map(([k, v]) => (
              <div className="mdp-card adm-kpi" key={k}>
                <span className="mdp-muted">{k}</span>
                <strong>{typeof v === "number" ? v.toLocaleString() : v}</strong>
              </div>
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
          <div className="adm-kpis">
            {Object.entries(data.totals).map(([k, v]) => (
              <div className="mdp-card adm-kpi" key={k}>
                <span className="mdp-muted">{k}</span>
                <strong>{v.toLocaleString()}</strong>
              </div>
            ))}
          </div>
          <div className="adm-two">
            <div className="mdp-card"><h2>New users per day</h2><Bars label="New users per day" rows={data.usersPerDay.map((r) => ({ key: r.day, value: r.count }))} /></div>
            <div className="mdp-card"><h2>Upcoming events by city</h2><Bars label="Upcoming events by city" rows={data.eventsByCity.map((r) => ({ key: r.name, value: r.count }))} /></div>
            <div className="mdp-card"><h2>RSVPs ({data.days} days)</h2><Bars label="RSVPs by status" rows={Object.entries(data.rsvpsByStatus).map(([key, value]) => ({ key, value }))} /></div>
            <div className="mdp-card"><h2>Go Together outings ({data.days} days)</h2><Bars label="Outings by status" rows={Object.entries(data.outingsByStatus).map(([key, value]) => ({ key, value }))} /></div>
          </div>
          <GateFunnel days={days} />
          <div className="mdp-card"><h2>Matches</h2><p>{data.matches.note} <a href={data.matches.href}>Open dating admin</a></p></div>
        </>
      )}
    </section>
  );
}

type SeoCity = { slug: string; name: string; countryCode: string; events: number; venues: number; communities: number; indexable: boolean; path: string };
export function AdminSeo() {
  const { data, error, loading, reload } = useAdmin<{ minEvents: number; cities: SeoCity[]; sitemap: string; robots: string }>("admin-v2/seo");
  const [only, setOnly] = useState<"" | "1" | "0">("");
  const rows = data?.cities.filter((c) => !only || (only === "1") === c.indexable) ?? [];
  return (
    <section>
      <Head title="SEO" sub="City page index status. The sitemap is generated on request from live data.">
        <a className="mdp-btn" href="/sitemap.xml" target="_blank" rel="noreferrer">View sitemap.xml</a>
        <a className="mdp-btn" href="/robots.txt" target="_blank" rel="noreferrer">View robots.txt</a>
      </Head>
      {data && <p className="adm-note" role="note">A city page is indexable with at least {data.minEvents} upcoming public event(s). Change this with <code>seo.indexMinEvents</code> in <Link href="/admin/config">Config</Link>. Adult (18+) events and venues are never listed in the sitemap.</p>}
      <Filter label="Index status" value={only} options={[["", "All"], ["1", "Indexable"], ["0", "Noindex"]] as const} onChange={setOnly} />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !rows.length ? (
        <Empty>No city pages yet. Cities appear once geo data is imported (/admin/geo) and they have events or venues.</Empty>
      ) : (
        <Table caption="City pages" head={["City", "Upcoming events", "Venues", "Communities", "Index"]}>
          {rows.map((c) => (
            <tr key={c.slug}>
              <td><a href={c.path}>{c.name}</a> <span className="mdp-muted">{c.countryCode}</span></td>
              <td>{c.events}</td>
              <td>{c.venues}</td>
              <td>{c.communities}</td>
              <td><Status value={c.indexable ? "INDEX" : "NOINDEX"} /></td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}

type Cat = { id: string; kind: string; slug: string; label: string; enabled: boolean; position: number };
export function AdminCategories() {
  const [kind, setKind] = useState<"EVENT" | "VENUE" | "COMMUNITY" | "GENRE">("EVENT");
  const { data, error, loading, reload } = useAdmin<{ rows: Cat[] }>(`admin-v2/categories?kind=${kind}`);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ slug: "", label: "" });
  async function act(path: string, payload: unknown, done: string) {
    setBusy(true);
    setMsg("");
    try {
      await api(path, payload);
      setMsg(done);
      reload();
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
          act("admin-v2/categories", { kind, slug: form.slug, label: form.label, position: data?.rows.length ?? 0 }, "Category added.").then(() => setForm({ slug: "", label: "" }));
        }}
      >
        <label>Slug<input required pattern="[A-Za-z0-9_-]+" maxLength={40} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label>
        <label>Label<input required maxLength={80} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
        <button className="mdp-btn mdp-primary" disabled={busy}>Add {kind.toLowerCase()} category</button>
      </form>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !data?.rows.length ? (
        <Empty>No {kind.toLowerCase()} categories stored. Use “Seed defaults” to copy the built-in taxonomy.</Empty>
      ) : (
        <Table caption="Categories" head={["Slug", "Label", "Order", "Enabled"]}>
          {data.rows.map((c) => (
            <CatRow key={c.id} c={c} busy={busy} save={(p) => act(`admin-v2/categories/${c.id}/update`, p, "Saved.")} />
          ))}
        </Table>
      )}
    </section>
  );
}
function CatRow({ c, save, busy }: { c: Cat; busy: boolean; save: (p: Partial<Cat>) => void }) {
  const [label, setLabel] = useState(c.label);
  return (
    <tr>
      <td><code>{c.slug}</code></td>
      <td>
        <form className="adm-row-form" onSubmit={(e) => { e.preventDefault(); save({ label }); }}>
          <label className="adm-sr" htmlFor={"l" + c.id}>Label for {c.slug}</label>
          <input id={"l" + c.id} value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
          <button className="mdp-btn adm-sm" disabled={busy || label === c.label}>Save</button>
        </form>
      </td>
      <td>
        <label className="adm-sr" htmlFor={"p" + c.id}>Order for {c.slug}</label>
        <input id={"p" + c.id} className="adm-num" type="number" min={0} max={1000} defaultValue={c.position} onBlur={(e) => Number(e.target.value) !== c.position && save({ position: Number(e.target.value) })} />
      </td>
      <td>
        <label className="adm-toggle">
          <input type="checkbox" checked={c.enabled} disabled={busy} onChange={(e) => save({ enabled: e.target.checked })} />
          <span>{c.enabled ? "Enabled" : "Disabled"}</span>
        </label>
      </td>
    </tr>
  );
}

type Setting = { key: string; help: string; value: unknown; updatedAt: string | null };
export function AdminConfig() {
  const { data, error, loading, reload } = useAdmin<{ keys: Setting[] }>("admin-v2/config");
  return (
    <section>
      <Head title="Platform configuration" sub="Allow-listed settings stored as JSON. Values are validated on the server." />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
        <div className="adm-settings">{data?.keys.map((s) => <SettingEditor key={s.key} s={s} onSaved={reload} />)}</div>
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
  async function toggle(value: boolean) {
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
  async function save(e: React.FormEvent) {
    e.preventDefault();
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      setMsg("Not valid JSON (strings need quotes, lists use [ ]).");
      return;
    }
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

type AuditRow = { id: string; action: string; targetId: string; detail: string; createdAt: string; actor: { username: string; name: string } | null };
export function AdminAudit() {
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string[]>([]);
  const qs = new URLSearchParams({ take: "50", ...(search && { q: search }), ...(cursor.length && { cursor: cursor[cursor.length - 1] }) });
  const { data, error, loading, reload } = useAdmin<{ rows: AuditRow[]; nextCursor: string | null }>(`admin-v2/audit?${qs}`);
  return (
    <section>
      <Head title="Audit log" sub="Every administrative and payment action. Search by action, target id, detail or actor username.">
        <Search value={search} onChange={(v) => { setCursor([]); setSearch(v); }} label="Search audit log" />
      </Head>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !data?.rows.length ? (
        <Empty>No audit entries match.</Empty>
      ) : (
        <>
          <Table caption="Audit log" head={["When", "Actor", "Action", "Target", "Detail"]}>
            {data.rows.map((r) => (
              <tr key={r.id}>
                <td>{when(r.createdAt)}</td>
                <td>{r.actor ? `@${r.actor.username}` : "system"}</td>
                <td><code>{r.action}</code></td>
                <td><code>{r.targetId}</code></td>
                <td className="adm-wrap">{r.detail}</td>
              </tr>
            ))}
          </Table>
          <div className="adm-actions adm-pager">
            <button className="mdp-btn" disabled={!cursor.length} onClick={() => setCursor(cursor.slice(0, -1))}>Newer</button>
            <button className="mdp-btn" disabled={!data.nextCursor} onClick={() => data.nextCursor && setCursor([...cursor, data.nextCursor])}>Older</button>
          </div>
        </>
      )}
    </section>
  );
}
