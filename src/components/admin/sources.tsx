"use client";
// Admin data-aggregation panels (PART 6.5): /admin/sources, /admin/imports, /admin/duplicates, /admin/geo.
// Rendered by ./console.tsx. All data comes from the admin-sources API; nothing here is invented.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Job = {
  id: string; status: string; fetched: number; created: number; updated: number; unchanged: number; duplicates: number; failed: number;
  error: string; startedAt: string | null; finishedAt: string | null; createdAt: string; params?: Record<string, unknown>;
  source?: { key: string; name: string }; triggeredBy?: { username: string } | null;
};
type Source = {
  id: string; key: string; name: string; connector: string; entity: string; enabled: boolean; config: Record<string, unknown>;
  license: string; licenseUrl: string; attribution: string; commercialUse: string; syncIntervalMinutes: number;
  lastSyncAt: string | null; lastStatus: string; nextSyncAt: string | null; hasApiKey: boolean; needsApiKey: boolean; records: number; lastJob: Job | null;
};
type ConnectorInfo = { id: string; name: string; entity: string; description: string; defaultConfig: Record<string, unknown>; license: string; attribution: string; commercialUse: string; needsApiKey: boolean };
type Paged<T> = { items: T[]; total: number; page: number; pages: number };

const fmt = (d: string | null | undefined) => (d ? new Date(d).toLocaleString() : "—");
const ACTIVE = new Set(["QUEUED", "RUNNING"]);
const statusClass = (s: string) => `mdp-badge mdp-data-status mdp-data-${s.toLowerCase()}`;

function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api<T>(path);
      setData(d);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Request failed.");
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    let live = true;
    if (path)
      api<T>(path)
        .then((d) => live && (setData(d), setError("")))
        .catch((e: Error) => live && setError(e.message || "Request failed."))
        .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path]);
  return { data, error, loading, reload: load, setData };
}

function Tabs({ active }: { active: string }) {
  const tabs = [
    ["sources", "Sources"],
    ["imports", "Imports"],
    ["duplicates", "Duplicates"],
    ["geo", "Geography & coverage"],
  ];
  return (
    <nav className="mdp-chips" aria-label="Data aggregation sections">
      {tabs.map(([k, label]) => (
        <a key={k} href={`/admin/${k}`} className={`mdp-chip${active === k ? " mdp-on" : ""}`} aria-current={active === k ? "page" : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="mdp-data-pager" role="navigation" aria-label="Pagination">
      <button className="mdp-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span className="mdp-muted">Page {page} of {pages}</span>
      <button className="mdp-btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

function Stats({ j }: { j: Job }) {
  const skipped = Math.max(0, j.fetched - j.created - j.updated - j.unchanged - j.failed);
  return (
    <dl className="mdp-data-stats">
      {([["Fetched", j.fetched], ["Created", j.created], ["Updated", j.updated], ["Unchanged", j.unchanged], ["Skipped", skipped], ["Possible duplicates", j.duplicates], ["Failed", j.failed]] as const).map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v.toLocaleString()}</dd></div>
      ))}
    </dl>
  );
}

// ───────────────────────── Sources ─────────────────────────
function SourceEditor({ source, onSaved, canStoreKeys }: { source: Source; onSaved: () => void; canStoreKeys: boolean }) {
  const [config, setConfig] = useState(JSON.stringify(source.config, null, 2));
  const [license, setLicense] = useState(source.license);
  const [licenseUrl, setLicenseUrl] = useState(source.licenseUrl);
  const [attribution, setAttribution] = useState(source.attribution);
  const [commercialUse, setCommercialUse] = useState(source.commercialUse);
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      await fn();
      setMsg(done);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(config);
    } catch {
      setErr("Config must be valid JSON.");
      return;
    }
    void act(() => api(`admin-sources/${source.id}/update`, { config: parsed, license, licenseUrl, attribution, commercialUse }), "Saved.");
  };
  return (
    <div className="mdp-data-editor">
      <form className="mdp-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label>Configuration (JSON)
          <textarea rows={6} value={config} onChange={(e) => setConfig(e.target.value)} spellCheck={false} className="mdp-data-code" />
        </label>
        <div className="mdp-data-row2">
          <label>Licence<input value={license} onChange={(e) => setLicense(e.target.value)} maxLength={200} /></label>
          <label>Licence URL<input value={licenseUrl} onChange={(e) => setLicenseUrl(e.target.value)} maxLength={500} /></label>
          <label>Attribution<input value={attribution} onChange={(e) => setAttribution(e.target.value)} maxLength={300} /></label>
          <label>Commercial use
            <select value={commercialUse} onChange={(e) => setCommercialUse(e.target.value)}>
              <option value="ALLOWED">Allowed</option><option value="RESTRICTED">Restricted</option><option value="UNVERIFIED">Unverified</option>
            </select>
          </label>
        </div>
        <div><button className="mdp-btn mdp-primary" disabled={busy}>Save settings</button></div>
      </form>
      {source.needsApiKey && (
        <form className="mdp-form mdp-data-key" onSubmit={(e) => { e.preventDefault(); void act(() => api(`admin-sources/${source.id}/key`, { apiKey }).then(() => setApiKey("")), "API key stored (encrypted)."); }}>
          <label>API key {source.hasApiKey ? <span className="mdp-badge">Key stored</span> : <span className="mdp-badge">No key</span>}
            <input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={canStoreKeys ? "Paste a new key to replace" : "Server has no DATA_SOURCE_SECRET"} disabled={!canStoreKeys} />
          </label>
          <div className="mdp-data-actions">
            <button className="mdp-btn mdp-primary" disabled={busy || !canStoreKeys || apiKey.length < 8} title={canStoreKeys ? undefined : "DATA_SOURCE_SECRET is not set on the server"}>Set key</button>
            <button type="button" className="mdp-btn" disabled={busy || !source.hasApiKey} onClick={() => void act(() => api(`admin-sources/${source.id}/key`, { clear: true }), "API key cleared.")}>Clear key</button>
          </div>
          {!canStoreKeys && <p className="mdp-muted">Keys cannot be stored until the server has DATA_SOURCE_SECRET configured.</p>}
        </form>
      )}
      {msg && <p role="status" className="mdp-data-ok">{msg}</p>}
      {err && <p role="alert" className="mdp-error">{err}</p>}
    </div>
  );
}

function RecordBrowser({ source }: { source: Source }) {
  const [page, setPage] = useState(1);
  const { data, error, loading } = useLoad<Paged<{ id: string; externalId: string; entityType: string; entityId: string; lastSeenAt: string; entity: { label: string; href: string; status?: string; detail?: string } | null }>>(`admin-sources/${source.id}/records?page=${page}`);
  if (loading && !data) return <div className="mdp-skeleton" aria-busy="true" />;
  if (error) return <p className="mdp-error" role="alert">{error}</p>;
  if (!data?.items.length) return <p className="mdp-empty">No records yet. Records appear after this source&apos;s first successful import.</p>;
  return (
    <div>
      <p className="mdp-muted">{data.total.toLocaleString()} imported records</p>
      <div className="mdp-data-tablewrap" tabIndex={0} role="region" aria-label="Source records">
        <table className="mdp-data-table">
          <thead><tr><th>External id</th><th>Entity</th><th>Status</th><th>Last seen</th></tr></thead>
          <tbody>
            {data.items.map((r) => (
              <tr key={r.id}>
                <td><code>{r.externalId}</code></td>
                <td>{r.entity ? <a href={r.entity.href}>{r.entity.label}</a> : <span className="mdp-muted">{r.entityType} (deleted)</span>}{r.entity?.detail && <div className="mdp-muted">{r.entity.detail}</div>}</td>
                <td>{r.entity?.status ?? r.entityType}</td>
                <td>{fmt(r.lastSeenAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={data.page} pages={data.pages} onPage={setPage} />
    </div>
  );
}

function CreateSource({ connectors, onCreated }: { connectors: ConnectorInfo[]; onCreated: () => void }) {
  const [connector, setConnectorId] = useState(connectors[0]?.id ?? "");
  const info = connectors.find((c) => c.id === connector);
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [config, setConfig] = useState(JSON.stringify(connectors[0]?.defaultConfig ?? {}, null, 2));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const setConnector = (id: string) => {
    setConnectorId(id);
    setConfig(JSON.stringify(connectors.find((c) => c.id === id)?.defaultConfig ?? {}, null, 2));
  };
  const submit = async () => {
    setErr("");
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(config);
    } catch {
      setErr("Config must be valid JSON.");
      return;
    }
    setBusy(true);
    try {
      await api("admin-sources", { connector, key, name, config: parsed, license: (parsed.license as string) || undefined, attribution: (parsed.attribution as string) || undefined });
      setKey("");
      setName("");
      onCreated();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="mdp-form mdp-card" onSubmit={(e) => { e.preventDefault(); void submit(); }} aria-labelledby="mdp-data-create">
      <h2 id="mdp-data-create">Add a data source</h2>
      <p className="mdp-muted">New sources start disabled with commercial use “unverified”. Record the licence before enabling. iCal feeds need publisher consent.</p>
      <div className="mdp-data-row2">
        <label>Connector
          <select value={connector} onChange={(e) => setConnector(e.target.value)}>
            {connectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Key<input required value={key} onChange={(e) => setKey(e.target.value.toLowerCase())} placeholder="e.g. ical:berlin-tech-meetups" pattern="[a-z0-9][a-z0-9:_\-]*" /></label>
        <label>Display name<input required value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></label>
      </div>
      {info && <p className="mdp-muted">{info.description} Licence: {info.license || "per publisher"}.</p>}
      <label>Configuration (JSON)<textarea rows={6} className="mdp-data-code" value={config} onChange={(e) => setConfig(e.target.value)} spellCheck={false} /></label>
      {err && <p className="mdp-error" role="alert">{err}</p>}
      <div><button className="mdp-btn mdp-primary" disabled={busy || !key || !name}>Create source</button></div>
    </form>
  );
}

function SourcesPanel() {
  const { data, error, loading, reload } = useLoad<{ sources: Source[]; connectors: ConnectorInfo[]; canStoreKeys: boolean }>("admin-sources");
  const [open, setOpen] = useState<{ id: string; tab: "settings" | "records" } | null>(null);
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [intervals, setIntervals] = useState<Record<string, number>>({});
  const anyActive = data?.sources.some((s) => s.lastJob && ACTIVE.has(s.lastJob.status));
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [anyActive, reload]);

  const mutate = async (s: Source, path: string, payload: unknown) => {
    setBusy(s.id);
    setRowErr((r) => ({ ...r, [s.id]: "" }));
    try {
      await api(`admin-sources/${s.id}/${path}`, payload);
      await reload();
    } catch (e) {
      setRowErr((r) => ({ ...r, [s.id]: (e as Error).message }));
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) return <div className="mdp-skeleton-page" aria-busy="true" aria-label="Loading sources" />;
  if (error) return <div className="mdp-error" role="alert">{error} <button className="mdp-btn" onClick={() => void reload()}>Retry</button></div>;
  if (!data) return null;
  return (
    <>
      {data.sources.length === 0 ? (
        <div className="mdp-card mdp-empty">
          <p>No data sources are registered yet. Seed the default registry (GeoNames enabled; OSM, Wikidata, Ticketmaster, Paris and NYC disabled), or add one below.</p>
          <button className="mdp-btn mdp-primary" onClick={() => void api("admin-sources/seed", {}).then(reload)}>Seed default sources</button>
        </div>
      ) : (
        <div className="mdp-card">
          <div className="mdp-data-tablewrap" tabIndex={0} role="region" aria-label="Data sources">
            <table className="mdp-data-table">
              <thead>
                <tr><th>Source</th><th>Enabled</th><th>Sync every</th><th>Licence</th><th>API key</th><th>Last sync</th><th>Records</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {data.sources.map((s) => {
                  const j = s.lastJob;
                  const running = !!j && ACTIVE.has(j.status);
                  const iv = intervals[s.id] ?? s.syncIntervalMinutes;
                  const keyMissing = s.needsApiKey && !s.hasApiKey;
                  return (
                    <tr key={s.id} className={open?.id === s.id ? "mdp-data-open" : undefined}>
                      <td>
                        <strong>{s.name}</strong>
                        <div className="mdp-muted"><code>{s.key}</code> · {s.connector} · {s.entity}</div>
                        {rowErr[s.id] && <div className="mdp-error" role="alert">{rowErr[s.id]}</div>}
                      </td>
                      <td>
                        <label className="mdp-data-switch">
                          <input type="checkbox" role="switch" checked={s.enabled} disabled={busy === s.id || (!s.enabled && keyMissing)} onChange={(e) => void mutate(s, "update", { enabled: e.target.checked })} aria-label={`${s.enabled ? "Disable" : "Enable"} ${s.name}`} />
                          <span aria-hidden="true" />
                        </label>
                        {!s.enabled && keyMissing && <div className="mdp-muted">Needs an API key</div>}
                      </td>
                      <td>
                        <form className="mdp-data-interval" onSubmit={(e) => { e.preventDefault(); void mutate(s, "update", { syncIntervalMinutes: iv }); }}>
                          <label className="mdp-sr" htmlFor={`iv-${s.id}`}>Sync interval in minutes for {s.name}</label>
                          <input id={`iv-${s.id}`} type="number" min={15} max={525600} value={iv} onChange={(e) => setIntervals((m) => ({ ...m, [s.id]: Number(e.target.value) }))} />
                          <span className="mdp-muted">min</span>
                          <button className="mdp-btn" disabled={busy === s.id || iv === s.syncIntervalMinutes}>Set</button>
                        </form>
                      </td>
                      <td>{s.license || <span className="mdp-badge">Missing</span>}<div className="mdp-muted">Commercial: {s.commercialUse.toLowerCase()}</div></td>
                      <td>{s.needsApiKey ? (s.hasApiKey ? <span className="mdp-badge">Stored</span> : <span className="mdp-badge mdp-adult">Not set</span>) : <span className="mdp-muted">Not needed</span>}</td>
                      <td>
                        <span className={statusClass(running ? j!.status : s.lastStatus)}>{running ? j!.status : s.lastStatus}</span>
                        <div className="mdp-muted">{fmt(s.lastSyncAt)}</div>
                        {s.enabled && s.nextSyncAt && <div className="mdp-muted">Next: {fmt(s.nextSyncAt)}</div>}
                        {j && <div className="mdp-muted">{j.created} new · {j.updated} updated · {j.failed} failed</div>}
                      </td>
                      <td>{s.records.toLocaleString()}</td>
                      <td>
                        <div className="mdp-data-actions">
                          <button className="mdp-btn mdp-primary" disabled={running || busy === s.id || keyMissing || !s.license} title={keyMissing ? "Store an API key first" : !s.license ? "Record the licence first" : running ? "Import in progress" : undefined} onClick={() => void mutate(s, "run", { params: {} })}>
                            {running ? "Running…" : "Run now"}
                          </button>
                          <button className="mdp-btn" aria-expanded={open?.id === s.id && open.tab === "settings"} onClick={() => setOpen(open?.id === s.id && open.tab === "settings" ? null : { id: s.id, tab: "settings" })}>Settings</button>
                          <button className="mdp-btn" aria-expanded={open?.id === s.id && open.tab === "records"} onClick={() => setOpen(open?.id === s.id && open.tab === "records" ? null : { id: s.id, tab: "records" })}>Records</button>
                          {j && <a className="mdp-btn" href={`/admin/imports?job=${j.id}`}>Last job</a>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {open && (() => {
            const s = data.sources.find((x) => x.id === open.id);
            if (!s) return null;
            return (
              <section className="mdp-data-drawer" aria-label={`${s.name} ${open.tab}`}>
                <h3>{s.name} · {open.tab === "settings" ? "Settings" : "Imported records"}</h3>
                {open.tab === "settings" ? <SourceEditor key={s.id + s.license + s.hasApiKey} source={s} canStoreKeys={data.canStoreKeys} onSaved={() => void reload()} /> : <RecordBrowser source={s} />}
              </section>
            );
          })()}
        </div>
      )}
      <CreateSource connectors={data.connectors} onCreated={() => void reload()} />
    </>
  );
}

// ───────────────────────── Imports ─────────────────────────
function JobDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error, reload } = useLoad<Job & { errors: { id: string; externalId: string; message: string; createdAt: string }[] }>(`admin-sources/jobs/${id}`);
  const active = data && ACTIVE.has(data.status);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void reload(), 2500);
    return () => clearInterval(t);
  }, [active, reload]);
  return (
    <section className="mdp-card mdp-data-drawer" aria-label="Import job detail">
      <div className="mdp-page-head"><h2>Job {id.slice(-8)}</h2><button className="mdp-btn" onClick={onClose}>Close</button></div>
      {error && <p className="mdp-error" role="alert">{error}</p>}
      {!data && !error && <div className="mdp-skeleton" aria-busy="true" />}
      {data && (
        <>
          <p><span className={statusClass(data.status)}>{data.status}</span> {data.source?.name} · started {fmt(data.startedAt)} · finished {fmt(data.finishedAt)} {data.triggeredBy ? `· by @${data.triggeredBy.username}` : "· by worker/CLI"}</p>
          {data.params && Object.keys(data.params).length > 0 && <p className="mdp-muted">Parameters: <code>{JSON.stringify(data.params)}</code></p>}
          <Stats j={data} />
          {data.error && <p className="mdp-error" role="alert">{data.error}</p>}
          <h3>Failures ({data.failed.toLocaleString()})</h3>
          {data.errors.length === 0 ? (
            <p className="mdp-muted">No record-level failures.</p>
          ) : (
            <div className="mdp-data-tablewrap" tabIndex={0} role="region" aria-label="Import errors">
              <table className="mdp-data-table"><thead><tr><th>External id</th><th>Error</th></tr></thead>
                <tbody>{data.errors.map((e) => <tr key={e.id}><td><code>{e.externalId || "—"}</code></td><td>{e.message}</td></tr>)}</tbody>
              </table>
              {data.failed > data.errors.length && <p className="mdp-muted">Showing the first {data.errors.length} failures.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ImportsPanel() {
  const initialJob = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("job") : null;
  const [jobId, setJobId] = useState<string | null>(initialJob);
  const [status, setStatus] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [page, setPage] = useState(1);
  const sources = useLoad<{ sources: Source[] }>("admin-sources");
  const qs = useMemo(() => new URLSearchParams({ page: String(page), ...(status ? { status } : {}), ...(sourceId ? { sourceId } : {}) }).toString(), [page, status, sourceId]);
  const { data, error, loading, reload } = useLoad<Paged<Job>>(`admin-sources/jobs?${qs}`);
  const anyActive = data?.items.some((j) => ACTIVE.has(j.status));
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [anyActive, reload]);
  return (
    <>
      {jobId && <JobDetail id={jobId} onClose={() => setJobId(null)} />}
      <div className="mdp-card">
        <div className="mdp-data-filters">
          <label>Source
            <select value={sourceId} onChange={(e) => { setSourceId(e.target.value); setPage(1); }}>
              <option value="">All sources</option>
              {sources.data?.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label>Status
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Any</option>{["QUEUED", "RUNNING", "SUCCEEDED", "PARTIAL", "FAILED"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
        {loading && !data && <div className="mdp-skeleton" aria-busy="true" />}
        {error && <p className="mdp-error" role="alert">{error}</p>}
        {data && data.items.length === 0 && <p className="mdp-empty">No import jobs match. Jobs are created by “Run now”, the worker (npm run worker) or the CLI (npm run import:sources -- --run &lt;key&gt;).</p>}
        {data && data.items.length > 0 && (
          <div className="mdp-data-tablewrap" tabIndex={0} role="region" aria-label="Import runs">
            <table className="mdp-data-table">
              <thead><tr><th>Started</th><th>Source</th><th>Status</th><th>Fetched</th><th>New</th><th>Updated</th><th>Unchanged</th><th>Dupes</th><th>Failed</th><th /></tr></thead>
              <tbody>
                {data.items.map((j) => (
                  <tr key={j.id}>
                    <td>{fmt(j.startedAt ?? j.createdAt)}</td>
                    <td>{j.source?.name}<div className="mdp-muted">{j.triggeredBy ? `@${j.triggeredBy.username}` : "worker/CLI"}</div></td>
                    <td><span className={statusClass(j.status)}>{j.status}</span>{j.error && <div className="mdp-muted mdp-data-clip" title={j.error}>{j.error}</div>}</td>
                    <td>{j.fetched.toLocaleString()}</td><td>{j.created.toLocaleString()}</td><td>{j.updated.toLocaleString()}</td><td>{j.unchanged.toLocaleString()}</td><td>{j.duplicates}</td><td>{j.failed}</td>
                    <td><button className="mdp-btn" onClick={() => setJobId(j.id)}>Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
      </div>
    </>
  );
}

// ───────────────────────── Duplicates ─────────────────────────
type Side = Record<string, unknown> & { id: string; name: string; href: string; city: string; sourceKey: string | null; attribution: string; status: string; _count: Record<string, number> };
type Candidate = { id: string; entityType: string; score: number; reason: string; status: string; createdAt: string; primary: Side | null; duplicate: Side | null };
const SIDE_FIELDS: Record<string, [string, string][]> = {
  VENUE: [["name", "Name"], ["category", "Category"], ["city", "City"], ["address", "Address"], ["website", "Website"], ["phone", "Phone"], ["openingHours", "Opening hours"], ["sourceKey", "Source"], ["status", "Status"]],
  EVENT: [["name", "Title"], ["category", "Category"], ["city", "City"], ["startsAt", "Starts"], ["venueName", "Venue"], ["address", "Address"], ["ticketUrl", "Tickets"], ["sourceKey", "Source"], ["status", "Status"]],
};

function DuplicatesPanel() {
  const askConfirm = useConfirm();
  const [status, setStatus] = useState("OPEN");
  const [entityType, setEntityType] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const { data, error, loading, reload } = useLoad<Paged<Candidate>>(`admin-sources/duplicates?status=${status}&page=${page}${entityType ? `&entityType=${entityType}` : ""}`);
  const resolve = async (c: Candidate, action: "merge" | "dismiss") => {
    if (action === "merge" && !(await askConfirm({ title: "Merge these records?", message: "Keep the left record, move saves/RSVPs/outings to it and hide the right one.", confirmLabel: "Merge" }))) return;
    setBusy(c.id);
    setErr("");
    try {
      await api(`admin-sources/duplicates/${c.id}/${action}`, {});
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const val = (s: Side | null, k: string) => {
    const v = s?.[k];
    if (v === null || v === undefined || v === "") return "—";
    if (k === "startsAt") return fmt(String(v));
    return String(v);
  };
  return (
    <div className="mdp-card">
      <div className="mdp-data-filters">
        <div className="mdp-chips" role="group" aria-label="Status">
          {["OPEN", "MERGED", "DISMISSED"].map((s) => <button key={s} className={`mdp-chip${status === s ? " mdp-on" : ""}`} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>{s.toLowerCase()}</button>)}
        </div>
        <div className="mdp-chips" role="group" aria-label="Entity type">
          {[["", "All"], ["VENUE", "Venues"], ["EVENT", "Events"]].map(([k, l]) => <button key={k} className={`mdp-chip${entityType === k ? " mdp-on" : ""}`} aria-pressed={entityType === k} onClick={() => { setEntityType(k); setPage(1); }}>{l}</button>)}
        </div>
      </div>
      {err && <p className="mdp-error" role="alert">{err}</p>}
      {loading && !data && <div className="mdp-skeleton" aria-busy="true" />}
      {error && <p className="mdp-error" role="alert">{error}</p>}
      {data && data.items.length === 0 && <p className="mdp-empty">No {status.toLowerCase()} duplicate candidates. Candidates are created when an import finds a record from another source with a similar name within 150 m (venues) or a similar title within ±30 minutes in the same city (events).</p>}
      {data?.items.map((c) => (
        <article key={c.id} className="mdp-data-dupe" aria-label={`Duplicate candidate, score ${c.score}`}>
          <header>
            <span className="mdp-badge">{c.entityType}</span> <strong>Score {(c.score * 100).toFixed(0)}%</strong> <span className="mdp-muted">{c.reason}</span>
          </header>
          <div className="mdp-data-compare mdp-data-tablewrap" tabIndex={0} role="region" aria-label="Compare duplicates">
            <table className="mdp-data-table">
              <thead><tr><th scope="col">Field</th><th scope="col">Keep (primary)</th><th scope="col">Duplicate</th></tr></thead>
              <tbody>
                {(SIDE_FIELDS[c.entityType] ?? []).map(([k, label]) => {
                  const a = val(c.primary, k), b = val(c.duplicate, k);
                  return <tr key={k} className={a !== b ? "mdp-data-diff" : undefined}><th scope="row">{label}</th><td>{a}</td><td>{b}</td></tr>;
                })}
                <tr><th scope="row">Links</th><td>{c.primary ? <a href={c.primary.href}>Open</a> : "deleted"}</td><td>{c.duplicate ? <a href={c.duplicate.href}>Open</a> : "deleted"}</td></tr>
                <tr><th scope="row">References</th><td>{c.primary ? JSON.stringify(c.primary._count) : "—"}</td><td>{c.duplicate ? JSON.stringify(c.duplicate._count) : "—"}</td></tr>
              </tbody>
            </table>
          </div>
          {c.status === "OPEN" && (
            <div className="mdp-data-actions">
              <button className="mdp-btn mdp-primary" disabled={busy === c.id || !c.primary || !c.duplicate} onClick={() => void resolve(c, "merge")}>Merge into primary</button>
              <button className="mdp-btn" disabled={busy === c.id} onClick={() => void resolve(c, "dismiss")}>Not a duplicate</button>
            </div>
          )}
        </article>
      ))}
      {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
    </div>
  );
}

// ───────────────────────── Geography & coverage ─────────────────────────
type Geo = { countries: number; regions: number; cities: number; withWikidata: number; featured: { slug: string; name: string; countryCode: string; population: number; timezone: string; wikidataId: string | null; _count: { venues: number; events: number } }[]; topCountries: { countryCode: string; cities: number }[] };
type Coverage = { cities: { slug: string; name: string; countryCode: string; venues: Record<string, number>; events: Record<string, number>; venueTotal: number; eventTotal: number }[] };

function GeoPanel() {
  const geo = useLoad<Geo>("admin-sources/geo");
  const [sourceKey, setSourceKey] = useState("");
  const sources = useLoad<{ sources: Source[] }>("admin-sources");
  const cov = useLoad<Coverage>(`admin-sources/coverage${sourceKey ? `?sourceKey=${encodeURIComponent(sourceKey)}` : ""}`);
  return (
    <>
      <div className="mdp-card">
        <h2>Gazetteer</h2>
        {geo.error && <p className="mdp-error" role="alert">{geo.error}</p>}
        {!geo.data && !geo.error && <div className="mdp-skeleton" aria-busy="true" />}
        {geo.data && (geo.data.cities === 0 ? (
          <p className="mdp-empty">No cities imported yet. Run the GeoNames source on the Sources tab (or <code>npm run import:sources -- --run geonames-cities</code>).</p>
        ) : (
          <>
            <dl className="mdp-data-stats">
              <div><dt>Countries</dt><dd>{geo.data.countries.toLocaleString()}</dd></div>
              <div><dt>Regions</dt><dd>{geo.data.regions.toLocaleString()}</dd></div>
              <div><dt>Cities</dt><dd>{geo.data.cities.toLocaleString()}</dd></div>
              <div><dt>With Wikidata id</dt><dd>{geo.data.withWikidata.toLocaleString()}</dd></div>
              <div><dt>Featured</dt><dd>{geo.data.featured.length}</dd></div>
            </dl>
            <h3>Featured launch cities</h3>
            <div className="mdp-data-tablewrap" tabIndex={0} role="region" aria-label="Cities">
              <table className="mdp-data-table">
                <thead><tr><th>City</th><th>Population</th><th>Time zone</th><th>Wikidata</th><th>Venues</th><th>Events</th></tr></thead>
                <tbody>{geo.data.featured.map((c) => (
                  <tr key={c.slug}><td><a href={`/cities/${c.slug}`}>{c.name}</a>, {c.countryCode}</td><td>{c.population.toLocaleString()}</td><td>{c.timezone}</td><td>{c.wikidataId ?? "—"}</td><td>{c._count.venues.toLocaleString()}</td><td>{c._count.events.toLocaleString()}</td></tr>
                ))}</tbody>
              </table>
            </div>
            <p className="mdp-attribution">City data: GeoNames (geonames.org), CC BY 4.0.</p>
          </>
        ))}
      </div>
      <div className="mdp-card">
        <div className="mdp-page-head">
          <h2>Imported coverage by city</h2>
          <label className="mdp-data-filters">Source
            <select value={sourceKey} onChange={(e) => setSourceKey(e.target.value)}>
              <option value="">All imported sources</option>
              {sources.data?.sources.filter((s) => s.entity !== "GEO").map((s) => <option key={s.id} value={s.key}>{s.name}</option>)}
            </select>
          </label>
        </div>
        {cov.error && <p className="mdp-error" role="alert">{cov.error}</p>}
        {!cov.data && !cov.error && <div className="mdp-skeleton" aria-busy="true" />}
        {cov.data && cov.data.cities.length === 0 && <p className="mdp-empty">No imported venues or upcoming events yet. Run a venue or event source for a city to see coverage here.</p>}
        {cov.data && cov.data.cities.length > 0 && (
          <div className="mdp-data-tablewrap" tabIndex={0} role="region" aria-label="City coverage">
            <table className="mdp-data-table">
              <thead><tr><th>City</th><th>Venues</th><th>Venue categories</th><th>Upcoming events</th><th>Event categories</th></tr></thead>
              <tbody>{cov.data.cities.map((c) => (
                <tr key={c.slug}>
                  <td><a href={`/cities/${c.slug}`}>{c.name}</a>, {c.countryCode}</td>
                  <td>{c.venueTotal.toLocaleString()}</td>
                  <td><div className="mdp-data-pills">{Object.entries(c.venues).sort((a, b) => b[1] - a[1]).map(([k, n]) => <span key={k} className="mdp-badge">{k.toLowerCase().replace(/_/g, " ")} {n}</span>)}</div></td>
                  <td>{c.eventTotal.toLocaleString()}</td>
                  <td><div className="mdp-data-pills">{Object.entries(c.events).sort((a, b) => b[1] - a[1]).map(([k, n]) => <span key={k} className="mdp-badge">{k} {n}</span>)}</div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

export function AdminSources({ route }: { route: string }) {
  const section = route.includes("imports") ? "imports" : route.includes("duplicates") ? "duplicates" : route.includes("geo") ? "geo" : "sources";
  const titles: Record<string, [string, string]> = {
    sources: ["Data sources", "Connectors, licences, API keys, schedules and manual imports."],
    imports: ["Import jobs", "Statistics and failures for every import run."],
    duplicates: ["Duplicate review", "Likely cross-source duplicates. Nothing is merged without review."],
    geo: ["Geography & coverage", "Countries, regions and cities, and imported data per city."],
  };
  return (
    <main className="mdp-data" aria-labelledby="mdp-data-title">
      <header className="mdp-page-head">
        <div>
          <p className="mdp-kicker">Data aggregation</p>
          <h1 id="mdp-data-title">{titles[section][0]}</h1>
          <p className="mdp-muted">{titles[section][1]}</p>
        </div>
      </header>
      <Tabs active={section} />
      {section === "sources" && <SourcesPanel />}
      {section === "imports" && <ImportsPanel />}
      {section === "duplicates" && <DuplicatesPanel />}
      {section === "geo" && <GeoPanel />}
    </main>
  );
}

export default AdminSources;
