// Dashboard KPIs, charts and system health (admin console › Dashboard; Slack /mdp kpis, status).
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { DEPLOY_KEY, gitSha, usage } from "@/lib/slack-ops";

const DAY = 86400_000;

// Fixed table names only: identifiers cannot be bound as parameters, so they come from this map, never from input.
const SERIES_TABLES = { User: Prisma.raw('"User"'), Post: Prisma.raw('"Post"'), Event: Prisma.raw('"Event"') } as const;

async function series(table: keyof typeof SERIES_TABLES, days = 30) {
  const since = new Date(Date.now() - days * DAY);
  const rows = await db.$queryRaw<{ d: Date; n: bigint }[]>`
    SELECT date_trunc('day', "createdAt") AS d, count(*)::bigint AS n FROM ${SERIES_TABLES[table]}
    WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`;
  const map = new Map(rows.map((r) => [new Date(r.d).toISOString().slice(0, 10), Number(r.n)]));
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(since.getTime() + (i + 1) * DAY).toISOString().slice(0, 10);
    return { day, n: map.get(day) ?? 0 };
  });
}

export async function kpis(now = new Date()) {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const d7 = new Date(now.getTime() - 7 * DAY);
  const d30 = new Date(now.getTime() - 30 * DAY);
  const [users, today_, week, dau, eventsLive, venues, communities, posts, creators, subs, txn, ppv, tips, openReports, pendingCreators, openTickets, openIncidents] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: today } } }),
    db.user.count({ where: { createdAt: { gte: d7 } } }),
    // Kept for Slack /mdp kpis.
    // Sessions are not refreshed after sign-in, so this is "distinct users who signed in during the last 24 h".
    db.session.findMany({ where: { createdAt: { gte: new Date(now.getTime() - DAY) } }, distinct: ["userId"], select: { userId: true } }).then((r) => r.length),
    db.event.count({ where: { status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: now } } } }),
    db.venue.count({ where: { status: "ACTIVE" } }),
    db.community.count({ where: { removed: false } }),
    db.post.count({ where: { removed: false } }),
    db.user.count({ where: { role: "CREATOR" } }),
    db.subscription.count({ where: { status: "ACTIVE" } }),
    db.paymentTransaction.aggregate({ where: { status: "SUCCEEDED", createdAt: { gte: d30 } }, _sum: { amountCents: true } }),
    db.postPurchase.aggregate({ where: { status: "SUCCEEDED", createdAt: { gte: d30 } }, _sum: { amountCents: true } }),
    db.tip.aggregate({ where: { status: "SUCCEEDED", createdAt: { gte: d30 } }, _sum: { amountCents: true } }),
    db.report.count({ where: { status: "OPEN" } }),
    db.creatorProfile.count({ where: { verification: "PENDING" } }),
    db.supportTicket.count({ where: { status: { not: "CLOSED" } } }),
    db.incident.count({ where: { status: { not: "RESOLVED" } } }),
  ]);
  return {
    users, signupsToday: today_, signups7d: week, dau, eventsLive, venues, communities, posts, creators,
    // Dating runs as a separate service with its own database (modules/dating); it is not counted here.
    datingProfiles: null as number | null,
    activeSubscriptions: subs,
    revenue30dCents: (txn._sum.amountCents ?? 0) + (ppv._sum.amountCents ?? 0) + (tips._sum.amountCents ?? 0),
    queues: { openReports, pendingCreators, openTickets, openIncidents },
  };
}

export async function charts() {
  const [signups, posts, events] = await Promise.all([series("User"), series("Post"), series("Event")]);
  return { signups, posts, events };
}

export async function health() {
  const t0 = Date.now();
  let dbOk = true;
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    dbOk = false;
  }
  const dbMs = Date.now() - t0;
  const [deploy, lastRun, running, usageItems] = await Promise.all([
    db.platformSetting.findUnique({ where: { key: DEPLOY_KEY } }).catch(() => null),
    db.jobRun.findFirst({ where: { kind: "refresh" }, orderBy: { startedAt: "desc" } }),
    db.jobRun.count({ where: { kind: "refresh", status: "RUNNING" } }),
    usage().catch(() => []),
  ]);
  const d = (deploy?.value ?? {}) as { sha?: string; at?: string };
  return {
    db: { ok: dbOk, ms: dbMs },
    deploy: { runningSha: gitSha() || null, recordedSha: d.sha ?? null, at: d.at ?? null },
    refresh: lastRun ? { id: lastRun.id, status: lastRun.status, startedAt: lastRun.startedAt, finishedAt: lastRun.finishedAt, running } : null,
    usage: usageItems,
    uptimeSeconds: Math.round(process.uptime()),
  };
}
