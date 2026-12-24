"use client";
// Shared UI helpers for the social, Go Together and communities modules.
import type { EmptyArtName } from "@/components/artwork/empty-art";
import { Button, Card, EmptyState, ListSkeleton } from "@/components/ui";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client";
import { usePrefetched } from "./prefetch";
import { GateButton, useAuthState, useGateReplayed, useRequireAuth } from "@/components/auth-gate";

export type UserCard = {
  id: string;
  name: string;
  username: string;
  avatarId: string | null;
};

/** A failed refresh can retain the current results, but never relabel another query's results. */
export function retainedResults<T>(previous: { key: string | null; data: T | null }, path: string | null) {
  return path && previous.key?.startsWith(path + "#") ? previous.data : null;
}

/** GET helper with loading, error and reload. Pass null to skip. */
export function useApi<T>(path: string | null) {
  const [tick, setTick] = useState(0);
  const key = path ? `${path}#${tick}` : null;
  // A server-prefetched payload for this path renders on the first pass; the mount fetch is then skipped.
  const seed = usePrefetched<T>(path);
  const seeded = useRef(seed !== undefined && path ? `${path}#0` : null);
  const [res, setRes] = useState<{
    key: string | null;
    data: T | null;
    error: string;
  }>(() =>
    seed !== undefined && path
      ? { key: `${path}#0`, data: seed, error: "" }
      : { key: null, data: null, error: "" },
  );
  useEffect(() => {
    if (!path || !key) return;
    if (seeded.current === key) {
      seeded.current = null;
      return;
    }
    let live = true;
    api<T>(path)
      .then((d) => live && setRes({ key, data: d, error: "" }))
      .catch(
        (e: Error) =>
          live &&
          setRes((r) => ({
            key,
            data: retainedResults(r, path),
            error: e.message || "Something went wrong.",
          })),
      );
    return () => {
      live = false;
    };
  }, [path, key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback(
    (data: T | null) => setRes((r) => ({ ...r, data })),
    [],
  );
  const loading = !!key && res.key !== key;
  // Keep showing previous data while reloading the same resource; drop it when the path changes.
  const data = retainedResults(res, path);
  return {
    data,
    error: loading ? "" : res.error,
    loading: loading && !data,
    reload,
    setData,
  };
}

/** Runs a POST action with busy + error state. */
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const run = useCallback(
    async <T,>(path: string, data: unknown = {}): Promise<T | null> => {
      setBusy(true);
      setError("");
      try {
        return await api<T>(path, data);
      } catch (e) {
        // 401: the sign-up gate has opened (lib/client.ts), so no inline error.
        if ((e as { status?: number }).status !== 401)
          setError((e as Error).message || "Something went wrong.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [],
  );
  return { busy, error, run, setError };
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="soc-skel">
      <ListSkeleton rows={rows} />
    </div>
  );
}
export function ErrorBox({
  error,
  onRetry,
}: {
  error: string;
  onRetry?: () => void;
}) {
  if (!error) return null;
  return (
    <div className="soc-error" role="alert">
      <span>{error}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function Empty({
  title,
  children,
  art = "people",
}: {
  title: string;
  children?: React.ReactNode;
  art?: EmptyArtName;
}) {
  return (
    <EmptyState art={art} title={title}>
      {children}
    </EmptyState>
  );
}
const noSubscription = () => () => {};

export function SignInPrompt({ what, headingLevel }: { what: string; headingLevel?: 1 | 2 }) {
  // Read after hydration: the server does not know the query string, and the two must render the same link.
  const here = useSyncExternalStore(noSubscription, () => location.pathname + location.search, () => "/home");
  return (
    <Card className="soc-signin">
      <EmptyState
        art="lock"
        title={`Sign in to ${what}.`}
        headingLevel={headingLevel}
      />
      <div className="soc-actions soc-actions-center">
        <GateButton
          action="other"
          title={`Sign up to ${what}`}
          className="ui-btn ui-btn--primary"
        >
          Sign up free
        </GateButton>
        <Button
          variant="secondary"
          href={`/login?next=${encodeURIComponent(here)}`}
        >
          Log in
        </Button>
      </div>
    </Card>
  );
}

/** Date and time in the place's own time zone; callers that know the city must pass it. */
export const when = (d: string | Date, timeZone = "UTC") =>
  new Date(d).toLocaleString("en-GB", { timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const ago = (d: string | Date) => {
  const s = Math.max(
    1,
    Math.round((Date.now() - new Date(d).getTime()) / 1000),
  );
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};
/** Abbreviations that stay in capitals inside a label ("AI and tech", not "Ai and tech"). */
const ACRONYMS = new Set(["ai", "lgbtq", "lgbtq+", "diy", "dj", "ux", "ui"]);
export const label = (s: string) =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .split(" ")
    .map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w))
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());

export { OUTING_KIND_LABELS } from "./outing-kinds";

/** Saves or unsaves an item. Signed-in visitors see whether it is already saved (GET saved/status). */
export function SaveButton({
  targetType,
  targetId,
  name,
}: {
  targetType: "EVENT" | "VENUE" | "COMMUNITY" | "OUTING";
  targetId: string;
  /** Shown in the sign-up gate: "Sign up to save <name>". */
  name?: string;
}) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const act = useAction();
  const gate = useRequireAuth();
  const { signedIn } = useAuthState();
  // Without this a saved item said "Save" after a reload, and pressing it removed the item.
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    api<{ saved: boolean }>(`saved/status?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}`)
      .then((r) => live && setSaved((cur) => cur ?? r.saved))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [signedIn, targetType, targetId]);
  useGateReplayed((path) => {
    if (path === "saved/toggle") setSaved(true);
  });
  return (
    <>
      <button
        type="button"
        className={`mdp-btn soc-save${saved ? " soc-save-on" : ""}`}
        aria-pressed={!!saved}
        disabled={act.busy}
        onClick={() =>
          gate(
            {
              action: "save",
              target: name,
              payload: {
                kind: "api",
                path: "saved/toggle",
                body: { targetType, targetId, saved: true },
              },
            },
            async () => {
              const r = await act.run<{ saved: boolean }>("saved/toggle", {
                targetType,
                targetId,
                saved: !saved,
              });
              if (r) setSaved(r.saved);
            },
          )
        }
      >
        {saved ? "Saved ✓" : "Save"}
      </button>
      {act.error && <span className="mdp-error">{act.error}</span>}
    </>
  );
}
