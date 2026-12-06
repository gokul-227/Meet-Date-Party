/**
 * WorkOS AuthKit, used the way Remote AI Platform uses it: MDP keeps its own sign-in screens and calls
 * the AuthKit API server-side (Magic Auth email codes, Google/Microsoft OAuth through WorkOS). WorkOS
 * proves who the person is; MDP then links the WorkOS user to its own User by verified email (the
 * OAuthAccount table, provider "workos", is MDP's user_identities) and issues its own session cookie.
 * WorkOS tokens are never stored or sent to the browser. Roles stay in MDP's User table.
 *
 * AUTH_PROVIDER=workos|builtin (default workos when WORKOS_CLIENT_ID and WORKOS_API_KEY are set).
 * "builtin" brings back MDP's own LoginCode email codes and direct Google/Microsoft OAuth for instant rollback.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";

export const WORKOS_PROVIDERS = {
  google: { label: "Google", workos: "GoogleOAuth" },
  microsoft: { label: "Microsoft", workos: "MicrosoftOAuth" },
} as const;
export type WorkOSProvider = keyof typeof WORKOS_PROVIDERS;
export const isWorkOSProvider = (v: string): v is WorkOSProvider => v in WORKOS_PROVIDERS;

export const CALLBACK_PATH = "/api/auth/workos/callback";
export const STATE_COOKIE = "mdp_workos_state";
export const STATE_TTL_SECONDS = 600;
const TIMEOUT_MS = 10000;

const apiBase = () => (process.env.WORKOS_API_URL || "https://api.workos.com").replace(/\/+$/, "");
export const workosConfigured = () => !!(process.env.WORKOS_CLIENT_ID && process.env.WORKOS_API_KEY);

/** The active sign-in stack. WorkOS unless explicitly set to builtin or WorkOS is not configured. */
export function authProvider(): "workos" | "builtin" {
  const raw = (process.env.AUTH_PROVIDER || "workos").trim().toLowerCase();
  if (raw === "builtin") return "builtin";
  return workosConfigured() ? "workos" : "builtin";
}
export const workosActive = () => authProvider() === "workos";

/** Providers shown on the sign-in screen (WORKOS_OAUTH_PROVIDERS, comma list; default google,microsoft). */
export function workosProviders() {
  const raw = (process.env.WORKOS_OAUTH_PROVIDERS ?? "google,microsoft").toLowerCase();
  const wanted = raw.split(",").map((s) => s.trim());
  return (Object.keys(WORKOS_PROVIDERS) as WorkOSProvider[])
    .filter((p) => wanted.includes(p))
    .map((p) => ({ id: p, label: WORKOS_PROVIDERS[p].label }));
}

export class WorkOSError extends Error {
  constructor(
    public status: number,
    public code = "",
  ) {
    super(`WorkOS error ${status} ${code}`.trim());
  }
}

async function call(path: string, init: RequestInit & { auth?: boolean } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  if (init.auth !== false) headers.Authorization = `Bearer ${process.env.WORKOS_API_KEY}`;
  const res = await fetch(apiBase() + path, { ...init, headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new WorkOSError(res.status, String(body.code ?? body.error ?? "").slice(0, 64));
  return body;
}

export type WorkOSUser = { id: string; email: string; emailVerified: boolean; name: string };

function toUser(body: Record<string, unknown>): WorkOSUser {
  const u = (body.user ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (!/^user_[A-Za-z0-9]{10,40}$/.test(str(u.id))) throw new WorkOSError(502, "user_missing");
  const email = str(u.email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new WorkOSError(502, "email_missing");
  const name = [str(u.first_name), str(u.last_name)].filter(Boolean).join(" ").trim();
  return { id: str(u.id), email: email.slice(0, 254), emailVerified: u.email_verified === true, name: (name || email.split("@")[0]).slice(0, 70) };
}

/** WorkOS emails a six-digit code (branded as Meet-Date-Party in the WorkOS dashboard). */
export async function sendMagicAuthCode(email: string) {
  await call("/user_management/magic_auth", { method: "POST", body: JSON.stringify({ email }) });
}

async function authenticate(payload: Record<string, string>) {
  const body = await call("/user_management/authenticate", {
    method: "POST",
    auth: false,
    body: JSON.stringify({
      client_id: process.env.WORKOS_CLIENT_ID,
      client_secret: process.env.WORKOS_API_KEY,
      ...payload,
    }),
  });
  return toUser(body);
}

export const verifyMagicAuthCode = (email: string, code: string) =>
  authenticate({ grant_type: "urn:workos:oauth:grant-type:magic-auth:code", email, code });

export const exchangeCode = (code: string) => authenticate({ grant_type: "authorization_code", code });

export function authorizationUrl(provider: WorkOSProvider, redirectUri: string, state: string) {
  const u = new URL(apiBase() + "/user_management/authorize");
  u.search = new URLSearchParams({
    client_id: process.env.WORKOS_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    provider: WORKOS_PROVIDERS[provider].workos,
    state,
  }).toString();
  return u.toString();
}

/**
 * The origin the browser is on, when it is one of MDP's own hosts (APP_URL or the admin host). The session
 * cookie is host-only, so the admin console signs in on admin.meet-date-party.com and the site on the apex.
 */
export function callbackOrigin(req: Request) {
  const app = new URL(process.env.APP_URL ?? req.url);
  const adminHost = (process.env.ADMIN_HOST || "admin.meet-date-party.com").toLowerCase();
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim().toLowerCase();
  if (host && host.replace(/:\d+$/, "") === adminHost) return `${app.protocol}//${adminHost}`;
  return app.origin;
}

export type StateCookie = { state: string; next: string; createdAt: number };
export const newState = (next: string): StateCookie => ({
  state: randomBytes(24).toString("base64url"),
  next,
  createdAt: Date.now(),
});
export const encodeState = (s: StateCookie) => Buffer.from(JSON.stringify(s)).toString("base64url");
export function checkState(cookie: string | undefined, returned: string | null, now = Date.now()) {
  if (!cookie || !returned) throw new WorkOSError(400, "state_missing");
  let s: StateCookie;
  try {
    s = JSON.parse(Buffer.from(cookie, "base64url").toString("utf8"));
  } catch {
    throw new WorkOSError(400, "state_invalid");
  }
  if (!s || typeof s.state !== "string" || typeof s.next !== "string" || typeof s.createdAt !== "number")
    throw new WorkOSError(400, "state_invalid");
  if (now - s.createdAt > STATE_TTL_SECONDS * 1000) throw new WorkOSError(400, "state_expired");
  const a = Buffer.from(s.state),
    b = Buffer.from(returned);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new WorkOSError(400, "state_mismatch");
  return s;
}

/** True when the request came in on the staff/admin host (sign-in there is for existing accounts only, like RAP's existingOnly). */
export function isAdminHostRequest(req: Request) {
  const adminHost = (process.env.ADMIN_HOST || "admin.meet-date-party.com").toLowerCase();
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim().toLowerCase();
  return !!host && host.replace(/:\d+$/, "") === adminHost;
}

/** Friendly, non-revealing messages for WorkOS Magic Auth failures. Returns [httpStatus, message]. */
export function magicAuthError(step: "send" | "verify", e: unknown): [number, string] {
  const status = e instanceof WorkOSError ? e.status : 0;
  const code = e instanceof WorkOSError ? e.code.toLowerCase() : "";
  if (status === 429 || code.includes("rate_limit"))
    return [429, "Too many attempts. Please wait a minute, then try again."];
  if (step === "send") return [502, "We couldn't send your code right now. Please try again in a moment."];
  if (code.includes("expired")) return [400, "That code has expired. Request a new code."];
  if (status >= 400 && status < 500) return [400, "That code is invalid or has expired. Request a new code."];
  return [503, "Sign-in is temporarily unavailable. Please try again shortly."];
}
