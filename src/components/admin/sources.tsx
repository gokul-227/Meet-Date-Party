"use client";
// Admin data-aggregation panels (PART 6.5): /admin/sources, /admin/imports, /admin/duplicates, /admin/geo.
// Rendered by ./console.tsx. All data comes from the admin-sources API; nothing here is invented.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
import { Can, Donut, Drawer, Empty, Failure, Head, Kpi, Loading, Monogram, Table, usePerms, when, words } from "./kit";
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
  lastSyncAt: string | null; lastStatus: string; nextSyncAt: string | null; hasApiKey: boolean; needsApiKey: boolean; records: number; lastJob: Job | null; configError?: string;
};
type ConnectorInfo = { id: string; name: string; entity: string; description: string; defaultConfig: Record<string, unknown>; license: string; attribution: string; commercialUse: string; needsApiKey: boolean };
type Paged<T> = { items: T[]; total: number; page: number; pages: number };

const fmt = when;
const ACTIVE = new Set(["QUEUED", "RUNNING"]);
const statusClass = (s: string) => `mdp-badge mdp-data-status mdp-data-${s.toLowerCase()}`;

function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loadedPath,setLoadedPath]=useState<string|null>(null);
  const loading=loadedPath!==path;
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api<T>(path);
      setData(d);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Request failed.");
    } finally {
      setLoadedPath(path);
    }
  }, [path]);
  useEffect(() => {
    let live = true;
    if (path)
      api<T>(path)
        .then((d) => live && (setData(d), setError("")))
        .catch((e: Error) => live && setError(e.message || "Request failed."))
        .finally(() => live && setLoadedPath(path));
    return () => {
      live = false;
    };
  }, [path]);
  return { data:loading ? null : data, error:loading ? "" : error, loading, reload: load };
}

/** 1440 -> "Once a day"; 90 -> "Every 1 h 30 min". */
export function everyWords(minutes: number) {
  if (minutes === 1440) return "Once a day";
  if (minutes === 10080) return "Once a week";
  if (minutes % 1440 === 0) return `Every ${minutes / 1440} days`;
  if (minutes === 60) return "Every hour";
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return `Every ${h ? `${h} h` : ""}${h && m ? " " : ""}${m ? `${m} min` : ""}`;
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
        <div key={k}><dt>{k}</dt><dd>{v.toLocaleString("en-GB")}</dd></div>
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
    // Only a changed configuration is sent (and checked), so a licence can be recorded even if the stored settings need work.
    const changed = JSON.stringify(parsed) !== JSON.stringify(source.config);
    void act(() => api(`admin-sources/${source.id}/update`, { ...(changed ? { config: parsed } : {}), license, licenseUrl, attribution, commercialUse }), "Settings saved.");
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
            <input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={canStoreKeys ? "Paste a new key to replace" : "Saving keys is not set up on this server"} disabled={!canStoreKeys} />
          </label>
          <div className="mdp-data-actions">
            <button className="mdp-btn mdp-primary" disabled={busy || !canStoreKeys || apiKey.length < 8} title={canStoreKeys ? undefined : "Saving keys is not set up on this server"}>Set key</button>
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
  const { data, error, loading, reload } = useLoad<Paged<{ id: string; externalId: string; entityType: string; entityId: string; lastSeenAt: string; entity: { label: string; href: string; status?: string; detail?: string } | null }>>(`admin-sources/${source.id}/records?page=${page}`);
  if (loading && !data) return <div className="mdp-skeleton" aria-busy="true" />;
  if (error) return <Failure error={error} retry={reload}/>;
  if (!data?.items.length) return <p className="mdp-empty">No records yet. Records appear after this source&apos;s first successful import.</p>;
  return (
    <div>
      <p className="mdp-muted">{data.total.toLocaleString("en-GB")} imported records</p>
      <Table caption="Source records" head={["External id", "Entity", "Status", "Last seen"]} serverPage search>
            {data.items.map((r) => (
              <tr key={r.id}>
                <td><code>{r.externalId}</code></td>
                <td>{r.entity ? <a href={r.entity.href}>{r.entity.label}</a> : <span className="mdp-muted">{r.entityType} (deleted)</span>}{r.entity?.detail && <div className="mdp-muted">{r.entity.detail}</div>}</td>
                <td>{r.entity?.status ?? r.entityType}</td>
                <td data-sort={r.lastSeenAt ?? ""}>{fmt(r.lastSeenAt)}</td>
              </tr>
            ))}
          </Table>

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
      <div>
        <button className="mdp-btn mdp-primary" disabled={busy || !key || !name} aria-describedby={!key || !name ? "new-source-why" : undefined}>Create source</button>
        {(!key || !name) && <small id="new-source-why" className="mdp-muted"> Fill in Key and Display name to create it.</small>}
      </div>
    </form>
  );
}

function SourcesPanel() {
  const edit = usePerms().can("data.manage");
  const confirm = useConfirm();
  const { data, error, loading, reload } = useLoad<{ sources: Source[]; connectors: ConnectorInfo[]; canStoreKeys: boolean }>("admin-sources");
  const [open, setOpen] = useState<{ id: string; tab: "settings" | "records" } | null>(null);
  const [seedError,setSeedError]=useState("");
  async function seed(){
    if(!(await confirm({title:"Add default sources?",confirmLabel:"Add sources"}))) return;
    setSeedError("");
    try { await api("admin-sources/seed", {}); await reload(); }
    catch(e){setSeedError((e as Error).message)}
  }
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [intervals, setIntervals] = useState<Record<string, number>>({});
  const anyActive = data?.sources.some((s) => s.lastJob && ACTIVE.has(s.lastJob.status));
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [anyActive, reload]);

  const [said, setSaid] = useState("");
  /** Run, switch and interval act at once (each is easy to change back) and say what happened. */
  const mutate = async (s: Source, path: string, payload: unknown) => {
    setBusy(s.id);
    setSaid("");
    setRowErr((r) => ({ ...r, [s.id]: "" }));
    try {
      await api(`admin-sources/${s.id}/${path}`, payload);
      const p = payload as { enabled?: boolean; syncIntervalMinutes?: number };
      setSaid(path === "run" ? `Import started for ${s.name}. Its result shows in Last sync; See the run has the details.`
        : p.enabled !== undefined ? `${s.name} is ${p.enabled ? "on: it imports on its schedule" : "off: no more scheduled imports"}.`
        : `${s.name} now syncs ${everyWords(p.syncIntervalMinutes ?? s.syncIntervalMinutes).toLowerCase()}.`);
      await reload();
    } catch (e) {
      setRowErr((r) => ({ ...r, [s.id]: (e as Error).message }));
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) return <Loading />;
  if (error) return <Failure error={error} retry={reload} />;
  if (!data) return null;
  const enabledCount = data.sources.filter((s) => s.enabled).length;
  const totalRecords = data.sources.reduce((sum, s) => sum + s.records, 0);
  const missingKeys = data.sources.filter((s) => s.needsApiKey && !s.hasApiKey).length;
  const runningCount = data.sources.filter((s) => s.lastJob && ACTIVE.has(s.lastJob.status)).length;
  const recordSlices = data.sources
    .filter((s) => s.records > 0)
    .sort((a, b) => b.records - a.records)
    .slice(0, 6)
    .map((s) => ({ label: s.name, value: s.records }));
  return (
    <>
      {data.sources.length > 0 && (
        <div className="adm-kpi-grid">
          <Kpi accent="green" label="Enabled sources" value={`${enabledCount} / ${data.sources.length}`} />
          <Kpi accent="blue" label="Total imported records" value={totalRecords.toLocaleString("en-GB")} />
          <Kpi accent="orange" label="API keys missing" value={missingKeys} tone={missingKeys ? "warn" : "ok"} />
          <Kpi accent="purple" label="Running imports" value={runningCount} tone={runningCount ? "ok" : undefined} />
        </div>
      )}
      {said && <p className="adm-note adm-q-done" role="status">{said}</p>}
      {recordSlices.length > 0 && (
        <Donut accent="pink" title="Imported records by source" items={recordSlices} />
      )}
      {data.sources.length === 0 ? (
        <div className="mdp-card">
          <Empty title="No data sources registered yet">
            <p>Seed the default registry (GeoNames enabled; OSM, Wikidata, Ticketmaster, Paris and NYC disabled), or add one below.</p>
            <Can p="data.manage"><button className="mdp-btn mdp-primary" onClick={seed}>Seed default sources</button></Can>
            {seedError && <p className="mdp-error" role="alert">{seedError}</p>}
          </Empty>
        </div>
      ) : (
        <div className="mdp-card">
          <Table caption="Data sources" filterBy="Enabled" head={["Source", "Enabled", "Sync every", "Licence", "API key", "Last sync", "Records", "Actions"]} details={false}>
                {data.sources.map((s) => {
                  const j = s.lastJob;
                  const running = !!j && ACTIVE.has(j.status);
                  const iv = intervals[s.id] ?? s.syncIntervalMinutes;
                  const keyMissing = s.needsApiKey && !s.hasApiKey;
                  // What stands between this source and a run, in the order staff fix it in Settings.
                  const blocked = keyMissing ? "Store an API key in Settings first." : !s.license ? "Record the licence in Settings first." : s.configError ? `${s.configError} Fix it in Settings.` : "";
                  return (
                    <tr key={s.id} className={open?.id === s.id ? "mdp-data-open" : undefined}>
                      <td>
                        <span className="adm-identity">
                          <Monogram label={s.name} shape="square" />
                          <span>
                            <strong>{s.name}</strong>
                            <div className="mdp-muted"><code>{s.key}</code> · {s.connector} · {s.entity}</div>
                          </span>
                        </span>
                        {rowErr[s.id] && <div className="mdp-error" role="alert">{rowErr[s.id]}</div>}
                      </td>
                      <td data-text={s.enabled?"Enabled":"Disabled"}>
                        <label className="mdp-data-switch">
                          <input type="checkbox" role="switch" checked={s.enabled} disabled={!edit || busy === s.id || (!s.enabled && keyMissing)} onChange={(e) => void mutate(s, "update", { enabled: e.target.checked })} aria-label={`${s.enabled ? "Disable" : "Enable"} ${s.name}`} />
                          <span aria-hidden="true" />
                        </label>
                        {!s.enabled && keyMissing && <div className="mdp-muted">Needs an API key</div>}
                      </td>
                      <td data-text={String(s.syncIntervalMinutes)}>
                        <form className="mdp-data-interval" onSubmit={(e) => { e.preventDefault(); void mutate(s, "update", { syncIntervalMinutes: iv }); }}>
                          <label className="mdp-sr" htmlFor={`iv-${s.id}`}>Sync interval in minutes for {s.name}</label>
                          <input id={`iv-${s.id}`} disabled={!edit} type="number" min={15} max={525600} value={iv} onChange={(e) => setIntervals((m) => ({ ...m, [s.id]: Number(e.target.value) }))} />
                          <span className="mdp-muted">min</span>
                          <small className="mdp-muted adm-block">{everyWords(s.syncIntervalMinutes)}</small>
                          {edit && <button className="mdp-btn" disabled={busy === s.id || iv === s.syncIntervalMinutes}>Set</button>}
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
                      <td>{s.records.toLocaleString("en-GB")}</td>
                      <td>
                        <div className="mdp-data-actions">
                          {edit && <button className="mdp-btn mdp-primary" disabled={running || busy === s.id || !!blocked} aria-describedby={blocked ? `why-${s.id}` : undefined} onClick={() => void mutate(s, "run", { params: {} })}>
                            {running ? "Running…" : "Run now"}
                          </button>}
                          {edit && !running && blocked && <small id={`why-${s.id}`} className="mdp-muted">{blocked}</small>}
                          {edit && <button className="mdp-btn" aria-expanded={open?.id === s.id && open.tab === "settings"} onClick={() => setOpen(open?.id === s.id && open.tab === "settings" ? null : { id: s.id, tab: "settings" })}>Settings</button>}
                          <button className="mdp-btn" aria-expanded={open?.id === s.id && open.tab === "records"} onClick={() => setOpen(open?.id === s.id && open.tab === "records" ? null : { id: s.id, tab: "records" })}>Records</button>
                          {j && <a className="mdp-btn" href={`/admin/imports?job=${j.id}`}>See the run</a>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </Table>

          {open && (() => {
            const s = data.sources.find((x) => x.id === open.id);
            if (!s) return null;
            return (
              <Drawer title={`${s.name} · ${open.tab === "settings" ? "Settings" : "Imported records"}`} onClose={()=>setOpen(null)}>
                {open.tab === "settings" ? <SourceEditor key={s.id + s.license + s.hasApiKey} source={s} canStoreKeys={data.canStoreKeys} onSaved={() => { setRowErr((r) => ({ ...r, [s.id]: "" })); void reload(); }} /> : <RecordBrowser source={s} />}
              </Drawer>
            );
          })()}
        </div>
      )}
      <Can p="data.manage"><CreateSource connectors={data.connectors} onCreated={() => void reload()} /></Can>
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
    <Drawer title={`Import run ${id.slice(-8)}`} onClose={onClose}>
      {error && <Failure error={error} retry={reload}/>}
      {!data && !error && <div className="mdp-skeleton" aria-busy="true" />}
      {data && (
        <>
          <p><span className={statusClass(data.status)}>{data.status}</span> {data.source?.name} · started {fmt(data.startedAt)} · finished {fmt(data.finishedAt)} {data.triggeredBy ? `· by @${data.triggeredBy.username}` : "· scheduled run"}</p>
          {data.params && Object.keys(data.params).length > 0 && <p className="mdp-muted">Parameters: <code>{JSON.stringify(data.params)}</code></p>}
          {data.fetched > 0 || !data.error ? <Stats j={data} /> : <p className="mdp-muted">Nothing was fetched.</p>}
          {data.error && <p className="mdp-error" role="alert">{data.error}</p>}
          <h3>Failures ({data.failed.toLocaleString("en-GB")})</h3>
          {data.errors.length === 0 ? (
            <p className="mdp-muted">No record-level failures.</p>
          ) : (
            <><Table caption="Import errors" head={["External id", "Error"]}>{data.errors.map((e) => <tr key={e.id}><td><code>{e.externalId || "—"}</code></td><td>{e.message}</td></tr>)}</Table>
              {data.failed > data.errors.length && <p className="mdp-muted">Showing the first {data.errors.length} failures.</p>}</>
          )}
        </>
      )}
    </Drawer>
  );
}

function ImportsPanel() {
  // ?job=<id> (from "See the run") opens that run. Read after mount, so the server and first client render match.
  const linkedJob = useSyncExternalStore(noSubscribe, () => new URLSearchParams(window.location.search).get("job"), () => null);
  const [closedJob, setClosedJob] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const jobId = picked ?? (linkedJob !== closedJob ? linkedJob : null);
  const setJobId = (id: string | null) => { if (!id) setClosedJob(linkedJob); setPicked(id); };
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
        {sources.error && <Failure error={sources.error} retry={sources.reload}/>}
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
        {error && <Failure error={error} retry={reload}/>}

        {data && (
          <Table caption="Import runs" head={["Started", "Source", "Status", "Fetched", "New", "Updated", "Unchanged", "Duplicates", "Failed", "Actions"]} serverPage search details={false}>
                {!data.items.length ? <tr><td colSpan={10} className="adm-empty-cell"><Empty title="No import jobs match">Try another status or choose Run now in Data sources. <button className="adm-link" onClick={reload}>Refresh</button></Empty></td></tr> : data.items.map((j) => (
                  <tr key={j.id}>
                    <td>{fmt(j.startedAt ?? j.createdAt)}</td>
                    <td>{j.source?.name}<div className="mdp-muted">{j.triggeredBy ? `@${j.triggeredBy.username}` : "Scheduled run"}</div></td>
                    <td><span className={statusClass(j.status)}>{j.status}</span>{j.error && <div className="mdp-muted mdp-data-clip" title={j.error}>{j.error}</div>}</td>
                    <td>{j.fetched.toLocaleString("en-GB")}</td><td>{j.created.toLocaleString("en-GB")}</td><td>{j.updated.toLocaleString("en-GB")}</td><td>{j.unchanged.toLocaleString("en-GB")}</td><td>{j.duplicates}</td><td>{j.failed}</td>
                    <td><button className="mdp-btn" onClick={() => setJobId(j.id)}>Details</button></td>
                  </tr>
                ))}
              </Table>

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

/** {"saves":2,"rsvps":0} -> "2 saves"; nothing linked -> "Nothing linked". */
function linked(side: Side | null) {
  if (!side) return "—";
  const parts = Object.entries(side._count ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${words(k).toLowerCase()}`);
  return parts.length ? parts.join(", ") : "Nothing linked";
}

function DuplicatesPanel() {
  const edit = usePerms().can("data.manage");
  const askConfirm = useConfirm();
  const [status, setStatus] = useState("OPEN");
  const [c,setCandidate]=useState<Candidate|null>(null);
  const [entityType, setEntityType] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const { data, error, loading, reload } = useLoad<Paged<Candidate>>(`admin-sources/duplicates?status=${status}&page=${page}${entityType ? `&entityType=${entityType}` : ""}`);
  const resolve = async (c: Candidate, action: "merge" | "dismiss") => {
    if (action === "merge" && !(await askConfirm({ title: "Merge these records?", message: "The left record stays. Saves, outings, RSVPs, invitations, posts and reviews move to it, and the right record is hidden.", confirmLabel: "Merge" }))) return;
    setBusy(c.id);
    setErr("");
    try {
      await api(`admin-sources/duplicates/${c.id}/${action}`, {});
      setDone(action === "merge" ? `Merged: “${c.duplicate?.name}” is hidden and what was linked to it moved to “${c.primary?.name}”.` : `Kept apart: “${c.primary?.name}” and “${c.duplicate?.name}” will not be suggested again.`);
      setCandidate(null);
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
          {["OPEN", "MERGED", "DISMISSED"].map((s) => <button key={s} className={`mdp-chip${status === s ? " mdp-on" : ""}`} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>{s[0] + s.slice(1).toLowerCase()}</button>)}
        </div>
        <div className="mdp-chips" role="group" aria-label="Entity type">
          {[["", "All"], ["VENUE", "Venues"], ["EVENT", "Events"]].map(([k, l]) => <button key={k} className={`mdp-chip${entityType === k ? " mdp-on" : ""}`} aria-pressed={entityType === k} onClick={() => { setEntityType(k); setPage(1); }}>{l}</button>)}
        </div>
      </div>
      {done && <p className="adm-note adm-q-done" role="status">{done}</p>}
      <Table caption="Possible duplicates" serverPage search details={false} head={["Type","Keep","Duplicate","Score","Reason","Found", "Actions"]}>
        {loading || error || !data?.items.length ? <tr><td colSpan={7} className="adm-empty-cell">
          {loading ? <Loading /> : error ? <Failure error={error} retry={reload}/> : (
            <Empty title={`No ${status.toLowerCase()} duplicate candidates`}>
              Imports flag similar names within 150 m for venues or similar titles within 30 minutes in the same city for events. <button className="adm-link" onClick={reload}>Refresh</button>
            </Empty>
          )}
        </td></tr> : data.items.map(item=><tr key={item.id}>
          <td>{words(item.entityType)}</td><td>{item.primary?.name ?? "Deleted"}</td><td>{item.duplicate?.name ?? "Deleted"}</td>
          <td>{(item.score*100).toFixed(0)}% match</td><td>{item.reason}</td><td data-sort={item.createdAt}>{fmt(item.createdAt)}</td>
          <td><button className="mdp-btn" onClick={()=>{setErr("");setCandidate(item)}}>Compare</button></td>
        </tr>)}
      </Table>
      {c && <Drawer title="Compare records" onClose={()=>!busy && setCandidate(null)}>
          {err && <p className="mdp-error" role="alert">{err}</p>}
          <header>
            <span className="mdp-badge">{words(c.entityType)}</span> <strong>{(c.score * 100).toFixed(0)}% match</strong> <span className="mdp-muted">{c.reason}</span>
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
                <tr><th scope="row">Linked to it</th><td>{linked(c.primary)}</td><td>{linked(c.duplicate)}</td></tr>
              </tbody>
            </table>
          </div>
          {c.status === "OPEN" && edit && (
            <div className="mdp-data-actions">
              <button className="mdp-btn mdp-primary" disabled={busy === c.id || !c.primary || !c.duplicate} onClick={() => void resolve(c, "merge")}>Merge into primary</button>
              <button className="mdp-btn" disabled={busy === c.id} onClick={() => void resolve(c, "dismiss")}>Not a duplicate, keep both</button>
            </div>
          )}
        </Drawer>}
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
        <h2>Places on file</h2>
        {geo.error && <Failure error={geo.error} retry={geo.reload}/>}
        {!geo.data && !geo.error && <div className="mdp-skeleton" aria-busy="true" />}
        {geo.data && (geo.data.cities === 0 ? (
          <p className="mdp-empty">No cities imported yet. Run GeoNames in Data sources.</p>
        ) : (
          <>
            <dl className="mdp-data-stats">
              <div><dt>Countries</dt><dd>{geo.data.countries.toLocaleString("en-GB")}</dd></div>
              <div><dt>Regions</dt><dd>{geo.data.regions.toLocaleString("en-GB")}</dd></div>
              <div><dt>Cities</dt><dd>{geo.data.cities.toLocaleString("en-GB")}</dd></div>
              <div><dt>With Wikidata id</dt><dd>{geo.data.withWikidata.toLocaleString("en-GB")}</dd></div>
              <div><dt>Featured</dt><dd>{geo.data.featured.length}</dd></div>
            </dl>
            <h3>Featured launch cities</h3>
            <Table caption="Cities" head={["City", "Population", "Time zone", "Wikidata", "Venues", "Events"]}>{geo.data.featured.map((c) => (
                  <tr key={c.slug}><td><a href={`/cities/${c.slug}`}>{c.name}</a>, {c.countryCode}</td><td>{c.population.toLocaleString("en-GB")}</td><td>{c.timezone}</td><td>{c.wikidataId ?? "—"}</td><td>{c._count.venues.toLocaleString("en-GB")}</td><td>{c._count.events.toLocaleString("en-GB")}</td></tr>
                ))}</Table>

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
        {sources.error && <Failure error={sources.error} retry={sources.reload}/>}
        {cov.error && <Failure error={cov.error} retry={cov.reload}/>}
        {!cov.data && !cov.error && <div className="mdp-skeleton" aria-busy="true" />}

        {cov.data && (
          <Table caption="City coverage" head={["City", "Venues", "Venue categories", "Upcoming events", "Event categories"]}>{!cov.data.cities.length ? <tr><td colSpan={5}>No coverage yet. Run a venue or event source to see coverage here. <button className="adm-link" onClick={cov.reload}>Refresh</button></td></tr> : cov.data.cities.map((c) => (
                <tr key={c.slug}>
                  <td><a href={`/cities/${c.slug}`}>{c.name}</a>, {c.countryCode}</td>
                  <td>{c.venueTotal.toLocaleString("en-GB")}</td>
                  <td><div className="mdp-data-pills">{Object.entries(c.venues).sort((a, b) => b[1] - a[1]).map(([k, n]) => <span key={k} className="mdp-badge">{k.toLowerCase().replace(/_/g, " ")} {n}</span>)}</div></td>
                  <td>{c.eventTotal.toLocaleString("en-GB")}</td>
                  <td><div className="mdp-data-pills">{Object.entries(c.events).sort((a, b) => b[1] - a[1]).map(([k, n]) => <span key={k} className="mdp-badge">{k} {n}</span>)}</div></td>
                </tr>
              ))}</Table>

        )}
      </div>
    </>
  );
}

export function AdminSources({ route }: { route: string }) {
  const section = route.includes("imports") ? "imports" : route.includes("duplicates") ? "duplicates" : route.includes("geo") ? "geo" : "sources";
  const titles: Record<string, [string, string]> = {
    sources: ["Data sources", "Where imported events and places come from."],
    imports: ["Import runs and failures", "What each import brought in, and what failed."],
    duplicates: ["Possible duplicates", "Places or events that may be the same. Nothing merges until you choose."],
    geo: ["Countries and cities", "Places on file and imported data per city."],
  };
  return (
    <section className="mdp-data" aria-label={titles[section][0]}>
      <Head title={titles[section][0]} sub={titles[section][1]} accent="pink" />
      {section === "sources" && <SourcesPanel />}
      {section === "imports" && <ImportsPanel />}
      {section === "duplicates" && <DuplicatesPanel />}
      {section === "geo" && <GeoPanel />}
    </section>
  );
}

export default AdminSources;
