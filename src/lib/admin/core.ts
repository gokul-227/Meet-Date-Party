// Shared admin service primitives (admin console API and Slack /mdp). Every mutation is authorised with
// requireStaff() and recorded with writeAudit(); services throw HttpError so both callers map errors the same way.
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";

export type Actor = Pick<User, "id" | "username" | "role"> & { staffRole?: User["staffRole"] };
type Tx = Prisma.TransactionClient;

/** 401 when signed out, 403 unless ADMIN (suspended admins are refused too). */
export function requireStaff<T extends Pick<User, "role" | "suspended">>(user: T | null | undefined): T {
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  if (user.role !== "ADMIN" || user.suspended) throw new HttpError(403, "Administrator access required.");
  return user;
}

/** One AuditLog row per admin mutation. `via` distinguishes the console from Slack. Pass `tx` (SEC-012) so the row
 *  commits or rolls back with the mutation it records. */
export async function writeAudit(actor: Pick<User, "id"> | null, action: string, targetId: string, detail = "", via = "console", tx: Tx = db) {
  const text = [via && `[${via}]`, detail].filter(Boolean).join(" ").slice(0, 2000);
  return tx.auditLog.create({ data: { actorId: actor?.id ?? null, action, targetId, detail: text } });
}

/** SEC-012: run `mutate` and its audit row in one transaction. The audit detail may depend on the mutation result. */
export async function audited<T>(
  actor: Pick<User, "id"> | null,
  action: string,
  targetId: string,
  via: string,
  mutate: (tx: Tx) => Promise<T>,
  detail: string | ((r: T) => string) = "",
): Promise<T> {
  return db.$transaction(async (tx) => {
    const r = await mutate(tx);
    await writeAudit(actor, action, targetId, typeof detail === "function" ? detail(r) : detail, via, tx);
    return r;
  });
}

export function notSelf(actor: Actor, targetId: string) {
  if (actor.id === targetId) throw new HttpError(400, "You cannot do this to your own admin account.");
}

export type Page = { page: number; take: number };
export const paging = (p: Partial<Page> = {}) => {
  const take = Math.min(100, Math.max(1, Math.trunc(p.take ?? 25)));
  const page = Math.max(1, Math.trunc(p.page ?? 1));
  return { take, skip: (page - 1) * take, page };
};
export const paged = <T>(rows: T[], total: number, p: { page: number; take: number }) => ({ rows, total, page: p.page, take: p.take, pages: Math.max(1, Math.ceil(total / p.take)) });
export const ci = (v?: string) => (v ? { contains: v, mode: "insensitive" as const } : undefined);

// ── Stripe (live). Secrets stay server-side; only ids and amounts leave this module. ──
export const stripeConfigured = () => !!(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_LIVE_KEY);
export async function stripe<T>(path: string, form?: Record<string, string>): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_LIVE_KEY;
  if (!key) throw new HttpError(503, "Stripe is not configured.");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: form ? new URLSearchParams(form) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new HttpError(502, `Stripe: ${data.error?.message ?? res.status}`);
  return data;
}
