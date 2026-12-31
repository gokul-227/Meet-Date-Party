// Billing: plans and prices, subscriptions, purchases, refunds (Stripe test mode), revenue.
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { notifyPayment } from "@/lib/slack";
import { type Actor, ci, paged, paging, stripe, stripeConfigured, writeAudit } from "./core";

type StripeList<T> = { data: T[]; has_more: boolean };
const by = { select: { id: true, username: true, name: true } } as const;

export async function plans() {
  const tiers = await db.membershipTier.findMany({ orderBy: [{ creatorId: "asc" }, { position: "asc" }], take: 200, select: { id: true, name: true, priceCents: true, currency: true, active: true, creator: by, _count: { select: { posts: true } } } });
  let prices: { id: string; nickname: string | null; unitAmount: number | null; currency: string; interval: string; active: boolean; product: string }[] = [];
  let stripeError = "";
  if (stripeConfigured())
    try {
      const r = await stripe<StripeList<{ id: string; nickname: string | null; unit_amount: number | null; currency: string; recurring: { interval: string } | null; active: boolean; product: string }>>("prices?active=true&limit=50");
      prices = r.data.map((p) => ({ id: p.id, nickname: p.nickname, unitAmount: p.unit_amount, currency: p.currency, interval: p.recurring?.interval ?? "one-off", active: p.active, product: p.product }));
    } catch (e) {
      stripeError = (e as Error).message;
    }
  else stripeError = "Test billing needs setup.";
  return { tiers, prices, stripeError };
}

export const subFilter = z.object({ q: z.string().max(100).optional(), status: z.enum(["PENDING", "ACTIVE", "CANCELED", "EXPIRED"]).optional(), page: z.coerce.number().optional(), take: z.coerce.number().optional() });

export async function subscriptions(f: z.infer<typeof subFilter>) {
  const p = paging(f);
  const where: Prisma.SubscriptionWhereInput = {
    status: f.status,
    OR: f.q ? [{ id: f.q }, { subscriber: { username: ci(f.q) } }, { creator: { username: ci(f.q) } }] : undefined,
  };
  const [rows, total, counts] = await Promise.all([
    db.subscription.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, status: true, renew: true, priceCents: true, currency: true, currentPeriodEnd: true, createdAt: true, subscriber: by, creator: by } }),
    db.subscription.count({ where }),
    db.subscription.groupBy({ by: ["status"], _count: true }),
  ]);
  return { ...paged(rows, total, p), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) };
}

/** Payments: subscription transactions, pay-per-view purchases and tips, newest first. */
export async function purchases(f: { kind?: string; q?: string; page?: number; take?: number }) {
  const p = paging(f);
  const kind = f.kind ?? "subscription";
  const userQ = f.q ? { username: ci(f.q) } : undefined;
  if (kind === "ppv") {
    const where: Prisma.PostPurchaseWhereInput = { user: userQ };
    const [rows, total] = await Promise.all([db.postPurchase.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, amountCents: true, currency: true, status: true, provider: true, createdAt: true, postId: true, user: by } }), db.postPurchase.count({ where })]);
    return paged(rows, total, p);
  }
  if (kind === "tip") {
    const where: Prisma.TipWhereInput = { sender: userQ };
    const [rows, total] = await Promise.all([db.tip.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, amountCents: true, currency: true, status: true, provider: true, createdAt: true, sender: by, recipient: by } }), db.tip.count({ where })]);
    return paged(rows.map((r) => ({ ...r, user: r.sender })), total, p);
  }
  const where: Prisma.PaymentTransactionWhereInput = { user: userQ };
  const [rows, total] = await Promise.all([db.paymentTransaction.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, amountCents: true, currency: true, status: true, provider: true, providerEventId: true, createdAt: true, user: by } }), db.paymentTransaction.count({ where })]);
  return paged(rows, total, p);
}

export const refundInput = z.object({
  paymentId: z.string().regex(/^(ch|py|pi)_[A-Za-z0-9]+$/, "Give a Stripe charge (ch_…) or payment intent (pi_…) id."),
  amountCents: z.number().int().positive().max(10_000_000).optional(),
  reason: z.string().trim().min(3).max(500),
  confirm: z.literal(true, { message: "Confirm the refund." }),
});

export async function refund(actor: Actor, input: z.infer<typeof refundInput>, via = "console") {
  const form: Record<string, string> = { [input.paymentId.startsWith("pi_") ? "payment_intent" : "charge"]: input.paymentId, "metadata[via]": via, "metadata[admin]": actor.username };
  if (input.amountCents) form.amount = String(input.amountCents);
  // Stripe is outside our database, so this cannot share a transaction: record the intent first (an unaudited
  // refund is impossible), then the outcome.
  await writeAudit(actor, "admin.billing.refund.request", input.paymentId, `${input.amountCents ?? "full"}: ${input.reason}`, via);
  const r = await stripe<{ id: string; amount: number; currency: string; status: string }>("refunds", form);
  await writeAudit(actor, "admin.billing.refund", input.paymentId, `${r.id} ${r.amount} ${r.currency} ${r.status}: ${input.reason}`, via);
  notifyPayment("refund issued", { refund: r.id, amount: `${(r.amount / 100).toFixed(2)} ${r.currency.toUpperCase()}`, by: `@${actor.username}`, via });
  return { ok: true, refund: r };
}

export async function recentCharges() {
  if (!stripeConfigured()) return { rows: [], error: "Test billing needs setup." };
  try {
    const r = await stripe<StripeList<{ id: string; amount: number; amount_refunded: number; currency: string; status: string; paid: boolean; created: number; payment_intent: string | null; description: string | null; billing_details?: { email?: string | null } }>>("charges?limit=25");
    return { rows: r.data.map((c) => ({ id: c.id, paymentIntent: c.payment_intent, amount: c.amount, refunded: c.amount_refunded, currency: c.currency, status: c.status, created: new Date(c.created * 1000), description: c.description ?? "", email: c.billing_details?.email ?? "" })), error: "" };
  } catch (e) {
    return { rows: [], error: (e as Error).message };
  }
}

export async function revenue(now = new Date()) {
  const since = new Date(now.getTime() - 180 * 86400_000);
  const rows = await db.$queryRaw<{ m: string; kind: string; cents: bigint; n: bigint }[]>`
    SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS m, 'subscription' AS kind, sum("amountCents")::bigint AS cents, count(*)::bigint AS n FROM "PaymentTransaction" WHERE status = 'SUCCEEDED' AND "createdAt" >= ${since} GROUP BY 1
    UNION ALL SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM'), 'ppv', sum("amountCents")::bigint, count(*)::bigint FROM "PostPurchase" WHERE status = 'SUCCEEDED' AND "createdAt" >= ${since} GROUP BY 1
    UNION ALL SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM'), 'tip', sum("amountCents")::bigint, count(*)::bigint FROM "Tip" WHERE status = 'SUCCEEDED' AND "createdAt" >= ${since} GROUP BY 1
    ORDER BY 1`;
  const months: Record<string, { month: string; subscription: number; ppv: number; tip: number; count: number }> = {};
  for (const r of rows) {
    const x = (months[r.m] ??= { month: r.m, subscription: 0, ppv: 0, tip: 0, count: 0 });
    x[r.kind as "subscription" | "ppv" | "tip"] += Number(r.cents);
    x.count += Number(r.n);
  }
  return { months: Object.values(months), currency: "EUR" };
}
