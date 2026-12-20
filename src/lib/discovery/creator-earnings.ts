// Creator earnings math (sandbox, ADR-009). Pure functions are unit-tested in tests/creator-earnings.test.ts.
import { setting } from "@/lib/platform-settings";
import { db } from "@/lib/db";

export const DEFAULT_PLATFORM_FEE_PERCENT = 20;

export function clampFeePercent(v: unknown) {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return DEFAULT_PLATFORM_FEE_PERCENT;
  return Math.min(100, Math.max(0, n));
}

// Fee is rounded half-up to the cent; net is always gross - fee so the parts sum exactly to the gross.
export function splitFee(grossCents: number, feePercent: number) {
  const fee = Math.round((grossCents * clampFeePercent(feePercent)) / 100);
  return { grossCents, feeCents: fee, netCents: grossCents - fee };
}

export const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export type Ledger = { source: "SUBSCRIPTION" | "PPV" | "TIP"; amountCents: number; at: Date };

export function summarize(rows: Ledger[], feePercent: number) {
  const months = new Map<string, Record<Ledger["source"], number>>();
  for (const r of rows) {
    const k = monthKey(r.at);
    const m = months.get(k) ?? { SUBSCRIPTION: 0, PPV: 0, TIP: 0 };
    m[r.source] += r.amountCents;
    months.set(k, m);
  }
  const byMonth = [...months.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([month, s]) => {
      const gross = s.SUBSCRIPTION + s.PPV + s.TIP;
      return { month, subscriptionsCents: s.SUBSCRIPTION, ppvCents: s.PPV, tipsCents: s.TIP, ...splitFee(gross, feePercent) };
    });
  const gross = rows.reduce((t, r) => t + r.amountCents, 0);
  // Total fee is the sum of monthly fees so totals and the monthly table always agree.
  const feeCents = byMonth.reduce((t, m) => t + m.feeCents, 0);
  return { feePercent: clampFeePercent(feePercent), grossCents: gross, feeCents, netCents: gross - feeCents, byMonth };
}

export function availableForPayout(netCents: number, payouts: { amountCents: number; status: string }[]) {
  const reserved = payouts.filter((p) => p.status !== "REJECTED").reduce((t, p) => t + p.amountCents, 0);
  return Math.max(0, netCents - reserved);
}

export async function platformFeePercent() {
  const s = await db.platformSetting.findUnique({ where: { key: "creator.platformFeePercent" } });
  return s ? clampFeePercent(s.value) : DEFAULT_PLATFORM_FEE_PERCENT;
}

/** Smallest payout: never under €10, and higher when the staff console says so. */
export const MIN_PAYOUT_CENTS = 1000;
export const minPayoutCents = async () => Math.max(MIN_PAYOUT_CENTS, await setting("creator.minPayoutCents", MIN_PAYOUT_CENTS));

export async function creatorLedger(creatorId: string): Promise<Ledger[]> {
  const [subs, ppv, tips] = await Promise.all([
    db.paymentTransaction.findMany({
      where: { status: "SUCCEEDED", subscription: { creatorId } },
      select: { amountCents: true, updatedAt: true },
    }),
    db.postPurchase.findMany({
      where: { status: "SUCCEEDED", post: { authorId: creatorId } },
      select: { amountCents: true, updatedAt: true },
    }),
    db.tip.findMany({ where: { status: "SUCCEEDED", recipientId: creatorId }, select: { amountCents: true, updatedAt: true } }),
  ]);
  return [
    ...subs.map((r) => ({ source: "SUBSCRIPTION" as const, amountCents: r.amountCents, at: r.updatedAt })),
    ...ppv.map((r) => ({ source: "PPV" as const, amountCents: r.amountCents, at: r.updatedAt })),
    ...tips.map((r) => ({ source: "TIP" as const, amountCents: r.amountCents, at: r.updatedAt })),
  ];
}

export async function creatorEarnings(creatorId: string) {
  const [ledger, fee, payouts] = await Promise.all([
    creatorLedger(creatorId),
    platformFeePercent(),
    db.payout.findMany({ where: { userId: creatorId }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const summary = summarize(ledger, fee);
  return { ...summary, minPayoutCents: await minPayoutCents(), availableCents: availableForPayout(summary.netCents, payouts), payouts, mode: "sandbox" as const };
}
