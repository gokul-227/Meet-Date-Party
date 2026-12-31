// Daily KPI digest to #kpis (RAP: 07:05 UTC). Called from the worker loop; posts at most once per UTC day
// per process. No-op when Slack is not configured or SLACK_KPI_DIGEST_ENABLED=false.
import type { PrismaClient } from "@prisma/client";
import { enabled, channelId, post } from "@/lib/slack";

export type DigestCounts = {
  users: number;
  signups24h: number;
  verified24h: number;
  activeSubscriptions: number;
  payments24h: number;
  revenue24hCents: number;
  openReports: number;
  pendingCreatorVerifications: number;
  eventsAwaitingReview: number;
  supportRequests24h: number;
  feedback: number;
  inquiries: number;
  reports24h: number;
};

export async function collectDigest(db: PrismaClient, now = new Date()): Promise<DigestCounts> {
  const since = new Date(now.getTime() - 86_400_000);
  const [users, signups24h, verified24h, activeSubscriptions, paid, openReports, pendingCreatorVerifications, eventsAwaitingReview, supportRequests24h, feedback, inquiries, reports24h] =
    await Promise.all([
      db.user.count(),
      db.user.count({ where: { createdAt: { gte: since } } }),
      db.user.count({ where: { emailVerifiedAt: { gte: since } } }),
      db.subscription.count({ where: { status: "ACTIVE" } }),
      db.paymentTransaction.aggregate({ where: { status: "SUCCEEDED", createdAt: { gte: since } }, _count: true, _sum: { amountCents: true } }),
      db.report.count({ where: { status: "OPEN" } }),
      db.creatorProfile.count({ where: { verification: "PENDING" } }),
      db.event.count({ where: { status: "PENDING_REVIEW" } }),
      db.supportTicket.count({ where: { createdAt: { gte: since } } }),
      db.supportTicket.count({ where: { subject: { equals: "Feedback", mode: "insensitive" }, createdAt: { gte: since } } }),
      db.supportTicket.count({ where: { subject: { equals: "Enterprise inquiry", mode: "insensitive" }, createdAt: { gte: since } } }),
      db.report.count({ where: { createdAt: { gte: since } } }),
    ]);
  return {
    users,
    signups24h,
    verified24h,
    activeSubscriptions,
    payments24h: paid._count,
    revenue24hCents: paid._sum.amountCents ?? 0,
    openReports,
    pendingCreatorVerifications,
    eventsAwaitingReview,
    supportRequests24h,
    feedback,
    inquiries,
    reports24h,
  };
}

export function formatDigest(c: DigestCounts) {
  return {
    text: ":bar_chart: Meet-Date-Party daily digest (last 24h)",
    fields: {
      Users: c.users,
      "Sign-ups": c.signups24h,
      "Emails verified": c.verified24h,
      "Active subscriptions": c.activeSubscriptions,
      Payments: `${c.payments24h} (${(c.revenue24hCents / 100).toFixed(2)})`,
      "Open reports": c.openReports,
      "Creator verifications pending": c.pendingCreatorVerifications,
      "Events awaiting review": c.eventsAwaitingReview,
      "Support requests": c.supportRequests24h,
      "Reports opened": c.reports24h,
      Feedback: c.feedback,
      "Enterprise inquiries": c.inquiries,
    },
  };
}

let lastDay = "";

/** True when the digest is due: after DIGEST_HOUR_UTC:05 (default 07:05) and not yet sent today. */
export function digestDue(now = new Date()) {
  const hour = Number(process.env.SLACK_KPI_DIGEST_HOUR_UTC ?? 7);
  const day = now.toISOString().slice(0, 10);
  if (day === lastDay) return false;
  return now.getUTCHours() > hour || (now.getUTCHours() === hour && now.getUTCMinutes() >= 5);
}

export function resetDigest() {
  lastDay = "";
}

/** Never throws. */
export async function maybeSendDigest(db: PrismaClient, now = new Date()): Promise<boolean> {
  try {
    if (process.env.SLACK_KPI_DIGEST_ENABLED === "false" || !enabled() || !channelId("kpis")) return false;
    if (!digestDue(now)) return false;
    lastDay = now.toISOString().slice(0, 10);
    const { text, fields } = formatDigest(await collectDigest(db, now));
    return await post("digest.daily", text, fields);
  } catch (e) {
    console.warn("Slack digest failed", { error: e instanceof Error ? e.name : "UnknownError" });
    return false;
  }
}
