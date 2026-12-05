"use client";
// Shared admin UI helpers (creator-admin agent).
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

export function useAdmin<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const key = `${path}#${tick}`;
  useEffect(() => {
    let live = true;
    api<T>(path)
      .then((d) => live && (setData(d), setError("")))
      .catch((e: Error) => live && setError(e.message || "Could not load."))
      .finally(() => live && setLoadedKey(key));
    return () => {
      live = false;
    };
  }, [path, key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading: loadedKey !== key, reload };
}

export const money = (cents: number, currency = "USD") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
export const when = (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");

export function Loading() {
  return <div className="mdp-skeleton" aria-busy="true" aria-label="Loading" />;
}
export function Failure({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="mdp-error" role="alert">
      {error}{" "}
      <button className="mdp-btn" onClick={retry}>
        Retry
      </button>
    </div>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="mdp-empty">{children}</div>;
}

export function Head({ title, children, sub }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <header className="mdp-page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="mdp-muted adm-sub">{sub}</p>}
      </div>
      {children && <div className="adm-head-tools">{children}</div>}
    </header>
  );
}

export function Filter<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="mdp-chips" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v || "all"} type="button" className="mdp-chip" aria-pressed={value === v} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function Search({ value, onChange, label = "Search" }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [draft, setDraft] = useState(value);
  return (
    <form
      className="adm-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onChange(draft.trim());
      }}
    >
      <label className="adm-sr" htmlFor={"s-" + label}>
        {label}
      </label>
      <input id={"s-" + label} type="search" placeholder={label} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="mdp-btn">Search</button>
    </form>
  );
}

export type Action = { key: string; label: string; tone?: "primary" | "danger"; extra?: Record<string, unknown>; confirm?: boolean };

// Row actions: each opens an inline confirmation with an optional moderator note, then POSTs to `${base}/${action}`.
export function RowActions({ base, actions, onDone }: { base: string; actions: Action[]; onDone: () => void }) {
  const [open, setOpen] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run(a: Action) {
    setBusy(true);
    setErr("");
    try {
      await api(`${base}/${a.key}`, { note, ...(a.extra ?? {}) });
      setOpen(null);
      setNote("");
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (open)
    return (
      <div className="adm-confirm">
        <label>
          Note for the audit log (optional)
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} autoFocus />
        </label>
        <div className="adm-actions">
          <button className={`mdp-btn ${open.tone === "danger" ? "adm-danger" : "mdp-primary"}`} disabled={busy} onClick={() => run(open)}>
            {busy ? "Working…" : `Confirm: ${open.label}`}
          </button>
          <button className="mdp-btn" disabled={busy} onClick={() => setOpen(null)}>
            Cancel
          </button>
        </div>
        {err && <p className="mdp-error" role="alert">{err}</p>}
      </div>
    );
  return (
    <div className="adm-actions">
      {actions.map((a) => (
        <button key={a.label} className={`mdp-btn adm-sm ${a.tone === "danger" ? "adm-danger" : a.tone === "primary" ? "mdp-primary" : ""}`} onClick={() => setOpen(a)}>
          {a.label}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, children, caption }: { head: string[]; children: React.ReactNode; caption: string }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <caption className="adm-sr">{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Status({ value }: { value: string }) {
  return <span className={`mdp-badge adm-st adm-st-${value.toLowerCase()}`}>{value.replace(/_/g, " ").toLowerCase()}</span>;
}

export type UserCard = { id: string; username: string; name: string; role?: string; suspended?: boolean } | null;
export const who = (u: UserCard | undefined) => (u ? `${u.name} (@${u.username})` : "—");

// ───────────── Console v3 primitives (tables with paging, drawers, confirm dialogs, KPIs, charts) ─────────────

export type Paged<T> = { rows: T[]; total: number; page: number; take: number; pages: number };

/** List state (search, filter, page) → query string; reloads when any part changes. */
export function useList<T>(base: string, initial: Record<string, string> = {}) {
  const [params, setParams] = useState<Record<string, string>>({ page: "1", ...initial });
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "")).toString();
  const res = useAdmin<Paged<T> & Record<string, unknown>>(`${base}?${qs}`);
  const set = (k: string, v: string) => setParams((p) => ({ ...p, [k]: v, ...(k === "page" ? {} : { page: "1" }) }));
  return { ...res, params, set };
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return (
    <nav className="adm-pager" aria-label="Pagination">
      <span className="mdp-muted">
        {total.toLocaleString()} total · page {page} of {pages}
      </span>
      <button className="mdp-btn adm-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <button className="mdp-btn adm-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}

/** Side drawer for record details (Escape and backdrop close). */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="adm-drawer-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="adm-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="mdp-btn adm-sm" onClick={onClose} aria-label="Close details">
            Close
          </button>
        </header>
        <div className="adm-drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export type ConfirmSpec = {
  title: string;
  text?: string;
  path: string;
  body?: Record<string, unknown>;
  danger?: boolean;
  reason?: "optional" | "required" | "none";
  typeToConfirm?: string; // e.g. DELETE
  label?: string;
};

/** Confirm dialog for every mutation: reason for the audit log, optional type-to-confirm for destructive ones. */
export function ConfirmDialog({ spec, onClose, onDone }: { spec: ConfirmSpec; onClose: () => void; onDone: (result: unknown) => void }) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const need = spec.reason ?? "optional";
  const blocked = (need === "required" && reason.trim().length < 5) || (!!spec.typeToConfirm && typed !== spec.typeToConfirm);
  async function go() {
    setBusy(true);
    setErr("");
    try {
      const r = await api(spec.path, { ...(spec.body ?? {}), ...(need !== "none" ? { reason } : {}), ...(spec.typeToConfirm ? { confirm: typed } : {}) });
      onDone(r);
    } catch (e) {
      setErr((e as Error).message || "Failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="adm-drawer-wrap adm-center" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="adm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="adm-dlg-t">
        <h2 id="adm-dlg-t">{spec.title}</h2>
        {spec.text && <p className="mdp-muted">{spec.text}</p>}
        {need !== "none" && (
          <label className="adm-field">
            Reason {need === "required" ? "(required, recorded in the audit log)" : "(optional, recorded in the audit log)"}
            <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          </label>
        )}
        {spec.typeToConfirm && (
          <label className="adm-field">
            Type <code>{spec.typeToConfirm}</code> to confirm
            <input value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
        {err && <p className="mdp-error" role="alert">{err}</p>}
        <div className="adm-actions">
          <button className="mdp-btn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className={`mdp-btn ${spec.danger ? "adm-danger" : "mdp-primary"}`} disabled={busy || blocked} onClick={go}>
            {busy ? "Working…" : (spec.label ?? "Confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Hook: `ask(spec)` opens a ConfirmDialog; `dialog` must be rendered. */
export function useConfirm(onDone: () => void) {
  const [spec, setSpec] = useState<ConfirmSpec | null>(null);
  const dialog = spec ? (
    <ConfirmDialog
      spec={spec}
      onClose={() => setSpec(null)}
      onDone={() => {
        setSpec(null);
        onDone();
      }}
    />
  ) : null;
  return { ask: setSpec, dialog };
}

export function Kpi({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div className={`adm-kpi2 ${tone ? "adm-tone-" + tone : ""}`}>
      <span className="adm-kpi2-label">{label}</span>
      <strong className="adm-kpi2-value">{value}</strong>
      {hint && <span className="adm-kpi2-hint">{hint}</span>}
    </div>
  );
}

/** Daily column chart (SVG, token colours, accessible summary). */
export function Columns({ title, data }: { title: string; data: { day: string; n: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((s, d) => s + d.n, 0);
  const w = 100 / Math.max(1, data.length);
  return (
    <figure className="adm-chart">
      <figcaption>
        <span>{title}</span>
        <strong>{total.toLocaleString()}</strong>
      </figcaption>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={`${title}: ${total} over ${data.length} days, peak ${max}`}>
        {data.map((d, i) => (
          <rect key={d.day} x={i * w + w * 0.15} width={w * 0.7} y={40 - (d.n / max) * 38} height={(d.n / max) * 38} rx={0.6}>
            <title>{`${d.day}: ${d.n}`}</title>
          </rect>
        ))}
      </svg>
      <div className="adm-chart-axis">
        <span>{data[0]?.day.slice(5)}</span>
        <span>{data[data.length - 1]?.day.slice(5)}</span>
      </div>
    </figure>
  );
}

export function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number; unit: string }) {
  const p = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="adm-meter">
      <div className="adm-meter-top">
        <span>{label}</span>
        <span>
          {used.toLocaleString()} / {limit.toLocaleString()} {unit} · {p}%
        </span>
      </div>
      <div className="adm-meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={label}>
        <span className={p >= 90 ? "adm-bad" : p >= 70 ? "adm-warn" : ""} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="adm-toolbar">{children}</div>;
}

export function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (v: string) => void }) {
  return (
    <label className="adm-select">
      <span className="adm-sr">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Standard list body: loading / error / empty / rows + pager. */
export function ListBody<T>({ state, cols, empty, row, caption }: { state: ReturnType<typeof useList<T>>; cols: string[]; empty: string; caption: string; row: (r: T) => React.ReactNode }) {
  const { data, error, loading, reload, set } = state;
  if (error) return <Failure error={error} retry={reload} />;
  if (!data) return <Loading />;
  return (
    <>
      <div aria-busy={loading}>
        <Table caption={caption} head={cols}>
          {data.rows.length ? data.rows.map(row) : (
            <tr>
              <td colSpan={cols.length} className="mdp-muted">{empty}</td>
            </tr>
          )}
        </Table>
      </div>
      <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => set("page", String(p))} />
    </>
  );
}
