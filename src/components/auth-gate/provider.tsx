"use client";
// Sign-up gate: everything is readable signed out (and by search engines, with identical HTML), but every action
// asks a signed-out visitor to sign up first. useRequireAuth() wraps an action; <AuthGate> wraps a clickable
// element; a 401 from any POST (lib/client.ts) opens the same modal as a safety net. The pending action is kept
// in sessionStorage and repeated once the visitor is back on the same page signed in (lib/auth-gate/intent.ts).
import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { trackMemberScreen } from "@/lib/analytics/client";
import { usePathname, useRouter } from "next/navigation";
import { AUTH_REQUIRED_EVENT, api, type AuthRequiredDetail } from "@/lib/client";
import {
  actionForApi,
  confirmCopyFor,
  gateTitle,
  ignoredApi,
  intentParamFor,
  replayable,
  saveIntent,
  stripIntentParam,
  takeIntent,
  toastForReplay,
  withIntentParam,
  type GateRequest,
  type Intent,
} from "@/lib/auth-gate/intent";
import { trackGate } from "@/lib/auth-gate/track";
import { SignupModal } from "./modal";
import { SignupPrompts } from "./prompts";
import "@/app/public-pages.css";

export const GATE_REPLAYED_EVENT = "mdp:gate-replayed";
const TOAST_KEY = "mdp-gate-toast";
type Gate = (req: GateRequest, run?: () => unknown) => boolean;
type GateContext = { signedIn: boolean; ready: boolean; requireAuth: Gate; join: () => void; showToast: (msg: string) => void };
const Ctx = createContext<GateContext | null>(null);

const here = () => (typeof window === "undefined" ? "/" : window.location.pathname + window.location.search);

/** Without a provider (should not happen in the app shell) the gate falls back to the full sign-in page. */
const fallback: GateContext = {
  signedIn: false,
  ready: true,
  join: () => window.location.assign(`/login?next=${encodeURIComponent(here())}`),
  showToast: () => {},
  requireAuth: (req) => {
    const returnTo = here();
    saveIntent(req, returnTo);
    const next = withIntentParam(returnTo, intentParamFor(req));
    window.location.assign(`/login?next=${encodeURIComponent(next)}`);
    return false;
  },
};

/**
 * `signedIn`: true/false when the shell knows the viewer, undefined to look it up (/api/me).
 * `pending`: the viewer is still loading; actions wait (they are not gated as signed out).
 */
export function AuthGateProvider({ signedIn: known, pending = false, children }: { signedIn?: boolean; pending?: boolean; children: ReactNode }) {
  const [looked, setLooked] = useState<boolean | null>(null);
  useEffect(() => {
    if (known !== undefined) return;
    let live = true;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => live && setLooked(!!u))
      .catch(() => live && setLooked(false));
    return () => {
      live = false;
    };
  }, [known]);
  const signedIn = known ?? looked ?? false;
  const ready = known !== undefined ? !pending : looked !== null;
  const [req, setReq] = useState<GateRequest | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<Intent | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [toast, setToast] = useState("");
  const pathname = usePathname();
  useEffect(() => {
    if (ready && pathname) trackMemberScreen(pathname, signedIn);
  }, [ready, signedIn, pathname]);
  const router = useRouter();

  const open = useCallback((r: GateRequest) => {
    saveIntent(r, here());
    setReq(r);
    trackGate("shown", r.action);
  }, []);

  const requireAuth = useCallback<Gate>(
    (r, run) => {
      if (signedIn) {
        run?.();
        return true;
      }
      if (!ready) return false;
      open(r);
      return false;
    },
    [signedIn, ready, open],
  );

  // Safety net: an action that slipped past useRequireAuth and came back 401.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<AuthRequiredDetail>).detail;
      if (!d || ignoredApi(d.path)) return;
      const action = actionForApi(d.path);
      open({ action, payload: replayable(d.path) ? { kind: "api", path: d.path, body: d.body ?? {} } : { kind: "none" } });
    };
    window.addEventListener(AUTH_REQUIRED_EVENT, on);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, on);
  }, [open]);

  // Back from sign-in on the page the action started on: never perform a mutation silently.
  // For API actions, show a one-tap explicit confirm bar; for read-only navigation, continue to the page.
  const replayed = useRef(false);
  useEffect(() => {
    if (!ready || !signedIn || replayed.current) return;
    const intent = takeIntent(window.location.pathname);
    if (!intent) return;
    replayed.current = true;
    clearIntentQuery();
    if (intent.payload.kind === "api") {
      setTimeout(() => setPendingConfirm(intent), 0);
      return;
    }
    if (intent.payload.kind === "nav") {
      trackGate("completed", intent.action);
      router.push(intent.payload.href);
      return;
    }
    trackGate("completed", intent.action);
    setTimeout(() => setToast("Welcome to Meet-Date-Party! You're signed in."), 0);
  }, [ready, signedIn, pathname, router]);

  const runConfirmedIntent = useCallback(async () => {
    if (!pendingConfirm || confirmBusy) return;
    setConfirmBusy(true);
    const intent = pendingConfirm;
    const msg = await applyIntent(intent);
    setConfirmBusy(false);
    setPendingConfirm(null);
    trackGate("completed", intent.action);
    if (msg) setToast(msg);
  }, [pendingConfirm, confirmBusy]);

  useEffect(() => {
    try {
      const t = sessionStorage.getItem(TOAST_KEY);
      if (t) {
        sessionStorage.removeItem(TOAST_KEY);
        setTimeout(() => setToast(t), 0);
      }
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const join = useCallback(() => open({ action: "other", title: "Join Meet-Date-Party — it's free" }), [open]);
  const showToast = useCallback((msg: string) => {
    if (msg) setToast(msg);
  }, []);
  const modalReturnTo = req ? withIntentParam(here(), intentParamFor(req)) : here();
  const value = useMemo(() => ({ signedIn, ready, requireAuth, join, showToast }), [signedIn, ready, requireAuth, join, showToast]);
  const confirmCopy = pendingConfirm ? confirmCopyFor(pendingConfirm) : null;
  return (
    <Ctx.Provider value={value}>
      {children}
      {req && <SignupModal req={req} returnTo={modalReturnTo} onClose={() => setReq(null)} />}
      {pendingConfirm && confirmCopy && (
        <div className="gate-confirm" role="region" aria-label="Confirm your action">
          <p>{confirmCopy.prompt}</p>
          <div className="gate-confirm__actions">
            <button
              type="button"
              className="ui-btn ui-btn--primary ui-btn--sm"
              disabled={confirmBusy}
              onClick={() => void runConfirmedIntent()}
            >
              {confirmBusy ? "Working…" : confirmCopy.confirmLabel}
            </button>
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--sm"
              disabled={confirmBusy}
              onClick={() => setPendingConfirm(null)}
            >
              Not now
            </button>
          </div>
        </div>
      )}
      <div className="gate-toast" role="status" aria-live="polite">
        {toast && <span>{toast}</span>}
      </div>
    </Ctx.Provider>
  );
}

function clearIntentQuery() {
  try {
    const cur = window.location.pathname + window.location.search + window.location.hash;
    const next = stripIntentParam(cur);
    if (next !== cur) window.history.replaceState(window.history.state, "", next);
  } catch {
    /* ignore */
  }
}

async function applyIntent(intent: Intent): Promise<string> {
  const p = intent.payload;
  const done = intent.title.replace(/^(Sign up|Join free) to /, "");
  try {
    if (p.kind === "api") {
      const result = await api(p.path, p.body ?? {});
      const msg = toastForReplay(intent, result);
      // A mounted component that shows this state reloads itself (useGateReplayed); otherwise reload the page.
      const handled = !window.dispatchEvent(new CustomEvent(GATE_REPLAYED_EVENT, { detail: { path: p.path }, cancelable: true }));
      if (!handled) {
        try {
          sessionStorage.setItem(TOAST_KEY, msg);
        } catch {
          /* ignore */
        }
        window.location.reload();
        return "";
      }
      return msg;
    }
    return "Welcome to Meet-Date-Party! You're signed in.";
  } catch (e) {
    return `You're signed in, but we couldn't ${done}: ${(e as Error).message}`;
  }
}

/** The gate. `gate(req, run)` runs `run` when signed in, otherwise opens the sign-up modal and remembers `req`. */
export function useRequireAuth(): Gate {
  return (useContext(Ctx) ?? fallback).requireAuth;
}
export function useAuthState() {
  const ctx = useContext(Ctx);
  const c = ctx ?? fallback;
  // `provided` is false on pages without a provider, where the answer is only a default.
  return { signedIn: c.signedIn, ready: c.ready, provided: !!ctx };
}
export function useGateToast() {
  return (useContext(Ctx) ?? fallback).showToast;
}
/** Join bar and slide-in for signed-out visitors; place it at the top of the page's main column. */
export function GatePrompts() {
  const c = useContext(Ctx);
  if (!c || !c.ready || c.signedIn) return null;
  return <SignupPrompts onSignup={c.join} />;
}
/** Re-run `cb` after the gate repeated an action for this component (e.g. reload the RSVP state). */
export function useGateReplayed(cb: (path: string) => void) {
  const ref = useRef(cb);
  useEffect(() => {
    ref.current = cb;
  });
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault(); // tells the gate this component refreshed itself
      ref.current((e as CustomEvent<{ path: string }>).detail?.path ?? "");
    };
    window.addEventListener(GATE_REPLAYED_EVENT, on);
    return () => window.removeEventListener(GATE_REPLAYED_EVENT, on);
  }, []);
}

/**
 * Wraps one clickable child. Signed in: the child's own onClick/href runs. Signed out: the click opens the gate.
 *   <AuthGate action="follow" target="Berghain"><button onClick={follow}>Follow</button></AuthGate>
 */
export function AuthGate({ children, ...req }: GateRequest & { children: ReactElement<{ onClick?: (e: MouseEvent) => void }> }) {
  const { signedIn } = useAuthState();
  const gate = useRequireAuth();
  if (!isValidElement(children) || signedIn) return children;
  return cloneElement(children, {
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      gate(req);
    },
  });
}

/** A button that only exists for signed-out visitors and opens the gate ("Sign up to RSVP"). */
export function GateButton({ className = "mdp-btn mdp-primary", children, ...req }: GateRequest & { className?: string; children?: ReactNode }) {
  const gate = useRequireAuth();
  return (
    <button type="button" className={className} onClick={() => gate(req)} aria-haspopup="dialog">
      {children ?? gateTitle(req)}
    </button>
  );
}
