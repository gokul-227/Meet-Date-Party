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
