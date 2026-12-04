"use client";
// Shared UI helpers for the social, Go Together and communities modules.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

export type UserCard = { id: string; name: string; username: string; avatarId: string | null };

/** GET helper with loading, error and reload. Pass null to skip. */
export function useApi<T>(path: string | null) {
  const [tick, setTick] = useState(0);
  const key = path ? `${path}#${tick}` : null;
  const [res, setRes] = useState<{ key: string | null; data: T | null; error: string }>({ key: null, data: null, error: "" });
  useEffect(() => {
    if (!path || !key) return;
    let live = true;
    api<T>(path)
      .then((d) => live && setRes({ key, data: d, error: "" }))
      .catch((e: Error) => live && setRes((r) => ({ key, data: r.data, error: e.message || "Something went wrong." })));
    return () => {
      live = false;
    };
  }, [path, key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((data: T | null) => setRes((r) => ({ ...r, data })), []);
  const loading = !!key && res.key !== key;
  // Keep showing previous data while reloading the same resource; drop it when the path changes.
  const samePath = res.key?.split("#")[0] === path;
  return { data: samePath ? res.data : null, error: loading ? "" : res.error, loading: loading && !(samePath && res.data), reload, setData };
}

/** Runs a POST action with busy + error state. */
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const run = useCallback(async <T,>(path: string, data: unknown = {}): Promise<T | null> => {
    setBusy(true);
    setError("");
    try {
      return await api<T>(path, data);
    } catch (e) {
      setError((e as Error).message || "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="soc-skel" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="mdp-skeleton" style={{ minHeight: 72 }} />
      ))}
    </div>
  );
}
export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div className="mdp-error" role="alert">
      {error}{" "}
      {onRetry && (
        <button type="button" className="soc-link" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mdp-empty">
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}
export function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="mdp-card mdp-empty">
      <strong>Sign in to {what}.</strong>
      <div style={{ marginTop: 10 }}>
        <Link className="mdp-btn mdp-primary" href="/login">
          Sign in
        </Link>{" "}
        <Link className="mdp-btn" href="/register">
          Create account
        </Link>
      </div>
    </div>
  );
}

export const when = (d: string | Date) =>
  new Date(d).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export const ago = (d: string | Date) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};
export const label = (s: string) => s.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export const OUTING_KIND_LABELS: Record<string, string> = {
  EVENT_COMPANION: "Event buddy",
  GROUP_OUTING: "Group outing",
  DATE: "Date",
  SOCIAL: "Social",
  NETWORKING: "Networking",
  TRAVEL: "Travel",
};

/** Toggles a SavedItem. Initial state is unknown until the first click (the list lives at /saved). */
export function SaveButton({ targetType, targetId }: { targetType: "EVENT" | "VENUE" | "COMMUNITY" | "OUTING"; targetId: string }) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const act = useAction();
  return (
    <>
      <button
        type="button"
        className="mdp-btn"
        aria-pressed={!!saved}
        disabled={act.busy}
        onClick={async () => {
          const r = await act.run<{ saved: boolean }>("saved/toggle", { targetType, targetId });
          if (r) setSaved(r.saved);
        }}
      >
        {saved ? "Saved ✓" : saved === false ? "Removed from saved" : "Save"}
      </button>
      {act.error && <span className="mdp-error">{act.error}</span>}
    </>
  );
}
