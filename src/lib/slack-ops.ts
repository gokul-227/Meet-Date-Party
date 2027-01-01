// Scheduled and interactive Slack alerts (RAP parity, docs/ops/SLACK.md). Reports add no scheduler of their own, so:
//   - grouping ("once per source per hour") and "once per day/week/month" claims live in the RateLimit table
//     (atomic upsert, shared by every process);
//   - the daily import digest (07:00 UTC), KPI digest (07:05 UTC), weekly SEO report (Mondays 07:30 UTC) and the
//     free-tier cost check run from the existing 2-hourly refresh job (runScheduledReports), not a new scheduler.
// Nothing here throws into the caller.
import { statfs } from "node:fs/promises";
import { db } from "@/lib/db";
import { createHash } from "node:crypto";
import { adminLink, alertButtons, channelId, enabled, notify, post, type Fields } from "@/lib/slack";
import { threshold } from "@/lib/slack-events";
import { collectDigest, formatDigest } from "@/lib/slack-digest";
import { indexNowKey } from "@/lib/indexnow";
import { sitemapFiles } from "@/lib/sitemap";

const warn = (msg: string, e: unknown) => console.warn(msg, { error: e instanceof Error ? e.message.slice(0, 200) : "UnknownError" });

/** Atomic counter in RateLimit: the number of hits of `key` inside its window (1 = first). */
export async function hit(key: string, expiresAt: Date): Promise<number> {
  const now = new Date();
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key","count","expiresAt","updatedAt") VALUES (${key},1,${expiresAt},${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" < ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" < ${now} THEN ${expiresAt} ELSE "RateLimit"."expiresAt" END,
      "updatedAt" = ${now}
    RETURNING "count"`;
  return Number(rows[0]?.count ?? 1);
}

const endOfUtcDay = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

// ── Interactive alerts ──

/** A failed data import: once per source per hour, with Run now / Pause / Acknowledge. */
export async function importFailed(sourceKey: string, error: string, jobId: string) {
  try {
    if (!enabled() || !channelId("imports")) return false;
    const n = await hit(`slack:import-fail:${sourceKey}`, new Date(Date.now() + 3600_000));
    if (n !== 1) return false;
    return await post("imports.failed", `:x: Import failing: *${sourceKey}*`, { reason: reasonOf(error), job: jobId, "grouped": "once per source per hour" }, {
      buttons: alertButtons([["Run now", `sources run ${sourceKey}`], ["Pause source", `sources pause ${sourceKey}`]]),
    });
  } catch (e) {
    warn("Slack import alert failed", e);
    return false;
  }
}

/** First line, short: "HTTPStatusError 429", "Invalid config: …". */
export const reasonOf = (error: string) => (error.split("\n")[0] ?? "").slice(0, 200) || "unknown";

/** A failed or partial refresh job: once per hour, with Retry / Acknowledge. */
export async function refreshFailed(status: string, fields: Fields) {
  try {
    if (!enabled() || !channelId("errors")) return false;
    const n = await hit("slack:refresh-fail", new Date(Date.now() + 3600_000));
    if (n !== 1) return false;
    return await post("jobs.refresh_failed", `:rotating_light: Refresh job ${status.toLowerCase()}`, fields, { buttons: alertButtons([["Retry", "jobs run"]]) });
  } catch (e) {
    warn("Slack refresh alert failed", e);
    return false;
  }
}

// ── Digests and reports ──

export async function importDigest(now = new Date()) {
  const since = new Date(now.getTime() - 86_400_000);
  const jobs = await db.importJob.findMany({
    where: { createdAt: { gte: since } },
    select: { status: true, created: true, updated: true, error: true, createdAt: true, source: { select: { key: true } } },
    orderBy: { createdAt: "asc" },
  });
  const by: Record<string, { ok: number; failed: number; saved: number; last: string }> = {};
  const status: Record<string, number> = {};
  for (const j of jobs) {
    status[j.status] = (status[j.status] ?? 0) + 1;
    const s = (by[j.source.key] ??= { ok: 0, failed: 0, saved: 0, last: "" });
    if (j.status === "FAILED") {
      s.failed++;
      s.last = reasonOf(j.error);
    } else s.ok++;
    s.saved += j.created + j.updated;
  }
  const runs = await db.jobRun.findMany({ where: { kind: "refresh", startedAt: { gte: since } }, select: { status: true, eventsDeleted: true } });
  const lines = Object.entries(by)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, s]) => `${s.failed ? ":x:" : ":white_check_mark:"} \`${k}\` ok ${s.ok} · failed ${s.failed} · saved ${s.saved}${s.last ? ` · last: ${s.last.slice(0, 80)}` : ""}`);
  const text = [
    ":inbox_tray: *Daily import digest* (last 24h)",
    `Runs by status: ${Object.entries(status).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`,
    `Refresh jobs: ${runs.length} (failed ${runs.filter((r) => r.status === "FAILED").length}), past events deleted ${runs.reduce((a, r) => a + r.eventsDeleted, 0)}`,
    ...lines.slice(0, 40),
  ].join("\n");
  return text;
}

export async function seoReport(now = new Date()) {
  const files = await sitemapFiles(now);
  const sections: Record<string, number> = {};
  for (const f of files) {
    const s = f.name.split(/[-_]/)[0];
    sections[s] = (sections[s] ?? 0) + 1;
  }
  const [events, venues, cities] = await Promise.all([
    db.event.count({ where: { status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: now } } } }),
    db.venue.count({ where: { status: "ACTIVE" } }),
    db.city.count({ where: { events: { some: { status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: now } } } } } }),
  ]);
  const last = await db.jobRun.findFirst({ where: { kind: "refresh", finishedAt: { not: null } }, orderBy: { startedAt: "desc" }, select: { details: true, finishedAt: true } });
  const idx = (last?.details as { indexNow?: { submitted?: number; status?: number[]; skipped?: string } | null } | null)?.indexNow;
  return {
    "sitemap files": files.length,
    sections: Object.entries(sections).map(([k, v]) => `${k} ${v}`).join(", "),
    "upcoming public events": events,
    "active venues": venues,
    "cities with events": cities,
    "IndexNow key": indexNowKey() ? "set" : "missing",
    "IndexNow last run": idx ? (idx.skipped ?? `${idx.submitted ?? 0} URLs, status ${(idx.status ?? []).join("/") || "-"}`) : "no submissions recorded",
  } satisfies Fields;
}

// ── Usage ──

export type UsageItem = { name: string; used: number; limit: number; unit: string };

const DB_LIMIT_MB = () => Number(process.env.DB_STORAGE_LIMIT_MB) || 10240;

/** Used and total space of the server disk the app runs on (GB), or null where it can't be read. */
async function serverDisk(): Promise<{ used: number; total: number } | null> {
  try {
    const s = await statfs("/");
    const gb = (blocks: number) => Math.round((blocks * s.bsize) / 1073741824);
    return { used: gb(s.blocks - s.bavail), total: gb(s.blocks) };
  } catch {
    return null;
  }
}

export async function usage(now = new Date()): Promise<UsageItem[]> {
  const [size] = await db.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database())::bigint AS bytes`;
  const month = now.toISOString().slice(0, 7);
  const serp = await db.dataSource.findMany({ where: { connector: "serpapi-google-events" }, select: { config: true } });
  let searches = 0, cap = 0;
  for (const s of serp) {
    const c = s.config as { _usage?: { month?: string; searches?: number }; monthlyCap?: number };
    if (c._usage?.month === month) searches += c._usage.searches ?? 0;
    cap = Math.max(cap, c.monthlyCap ?? 250);
  }
  const disk = await serverDisk();
  return [
    { name: "Database size", used: Math.round(Number(size?.bytes ?? 0) / 1048576), limit: DB_LIMIT_MB(), unit: "MB" },
    ...(disk && disk.total > 0 ? [{ name: "Server disk", used: disk.used, limit: disk.total, unit: "GB" }] : []),
    { name: "Event search lookups", used: searches, limit: cap || 250, unit: "searches" },
  ];
}

export const pct = (u: UsageItem) => (u.limit > 0 ? Math.round((u.used / u.limit) * 100) : 0);

/** #costs at the warning percentage (slack.costWarnPercent, default 70 %) and 90 %: each level posts once per item per month. */
export async function costCheck(now = new Date()) {
  if (!enabled() || !channelId("costs")) return 0;
  const month = now.toISOString().slice(0, 7);
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  let posted = 0;
  for (const u of await usage(now)) {
    const p = pct(u);
    const warnAt = Math.min(threshold("cost.threshold"), 89);
    const level = p >= 90 ? 90 : p >= warnAt ? warnAt : 0;
    if (!level) continue;
    if ((await hit(`slack:cost:${month}:${u.name}:${level}`, monthEnd)) !== 1) continue;
    if (await post("cost.threshold", `${level >= 90 ? ":red_circle:" : ":large_orange_circle:"} ${u.name} at ${p}% of its limit`, { used: `${u.used} ${u.unit}`, limit: `${u.limit} ${u.unit}`, month })) posted++;
  }
  return posted;
}

// ── Schedule (called at the end of every refresh job run) ──

function due(now: Date, hour: number, minute: number) {
  return now.getUTCHours() > hour || (now.getUTCHours() === hour && now.getUTCMinutes() >= minute);
}

/** Daily import digest ≥07:00 UTC, KPI digest ≥07:05 UTC, weekly SEO report Mondays ≥07:30 UTC, cost check. */
export async function runScheduledReports(now = new Date()) {
  const out: string[] = [];
  if (!enabled()) return out;
  const day = now.toISOString().slice(0, 10);
  const tasks: [string, () => Promise<boolean>][] = [];
  if (due(now, 7, 0) && channelId("imports"))
    tasks.push([`imports:${day}`, async () => post("imports.digest", await importDigest(now))]);
  if (process.env.SLACK_KPI_DIGEST_ENABLED !== "false" && due(now, 7, 5) && channelId("kpis"))
    tasks.push([`kpis:${day}`, async () => {
      const { text, fields } = formatDigest(await collectDigest(db, now));
      return post("digest.daily", text, fields);
    }]);
  if (process.env.SLACK_KPI_DIGEST_ENABLED !== "false" && now.getUTCDay() === 1 && due(now, 7, 10) && channelId("kpis"))
    tasks.push([`weekly:${day}`, async () => weeklyDigest(now)]);
  if (due(now, 7, 5) && channelId("kpis")) tasks.push([`milestone:${day}`, async () => milestone(now)]);
  if (now.getUTCDay() === 1 && due(now, 7, 30) && channelId("seo"))
    tasks.push([`seo:${day}`, async () => post("digest.seo_weekly", ":mag: Weekly SEO report", await seoReport(now))]);
  for (const [key, run] of tasks) {
    try {
      if ((await hit(`slack:once:${key}`, endOfUtcDay(now))) !== 1) continue;
      if (await run()) out.push(key);
    } catch (e) {
      warn(`Slack report ${key} failed`, e);
    }
  }
  try {
    out.push(...(await backlogs(now)).map((b) => `backlog:${b}`));
  } catch (e) {
    warn("Slack backlog check failed", e);
  }
  try {
    if (await costCheck(now)) out.push("costs");
  } catch (e) {
    warn("Slack cost check failed", e);
  }
  return out;
}

// ── Deploys ──

export const gitSha = () => (process.env.RENDER_GIT_COMMIT || process.env.GIT_SHA || process.env.SOURCE_COMMIT || "").trim();
export const DEPLOY_KEY = "ops.deploy.sha";

/** On boot: when the running git SHA differs from the stored one, store it and post to #deploys once. */
export async function announceDeploy() {
  try {
    const sha = gitSha();
    if (!sha) return false;
    const prev = await db.platformSetting.findUnique({ where: { key: DEPLOY_KEY } });
    const prevSha = (prev?.value as { sha?: string } | null)?.sha ?? "";
    if (prevSha === sha) return false;
    // Claim with a conditional write so two booting instances post once.
    const value = { sha, at: new Date().toISOString(), previous: prevSha };
    if (prev) {
      const n = await db.$executeRaw`UPDATE "PlatformSetting" SET "value" = ${JSON.stringify(value)}::jsonb, "updatedAt" = now() WHERE "key" = ${DEPLOY_KEY} AND "value"->>'sha' = ${prevSha}`;
      if (n !== 1) return false;
    } else {
      try {
        await db.platformSetting.create({ data: { key: DEPLOY_KEY, value } });
      } catch {
        return false;
      }
    }
    // The repository URL comes from the environment so no account name is hard-coded in source.
    const repo = process.env.GITHUB_REPOSITORY_URL?.replace(/\/+$/, "");
    return await post("deploy.result", ":rocket: Deployed to production", {
      sha: sha.slice(0, 12),
      previous: prevSha ? prevSha.slice(0, 12) : "first recorded",
      commit: repo ? `${repo}/commit/${sha}` : sha,
      service: process.env.RENDER_SERVICE_NAME,
    });
  } catch (e) {
    warn("Deploy announcement failed", e);
    return false;
  }
}

// ── Bursts, devices, backlogs, milestones (slack-events.ts thresholds) ──

const tenMinuteSlot = (now = Date.now()) => Math.floor(now / 600_000);

/** A failed sign-in code: posts once when the 10-minute count reaches the threshold. Never throws. */
export async function authFailure(now = Date.now()) {
  try {
    const slot = tenMinuteSlot(now);
    const n = await hit(`slack:auth-fail:${slot}`, new Date((slot + 2) * 600_000));
    if (n !== threshold("security.auth_failures")) return false;
    return await post("security.auth_failures", ":closed_lock_with_key: Repeated failed sign-in codes", { "failures in 10 minutes": n, threshold: n });
  } catch (e) {
    warn("Slack auth-failure alert failed", e);
    return false;
  }
}

/** "Chrome on macOS": browser and system only (no version, no IP). */
export function deviceLabel(ua: string) {
  const b = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other browser";
  const o = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "other system";
  return `${b} on ${o}`;
}

export function deviceFingerprint(userId: string, ua: string) {
  return createHash("sha256").update(`${userId}|${ua.replace(/[\d.]+/g, "")}`).digest("hex").slice(0, 32);
}

/** Staff sign-in: the first device is recorded quietly; any later new device posts to #security. Kept in the audit
 * log (staff.device), so no new table. Never throws. */
export async function staffDevice(user: { id: string; username: string; role: string }, ua: string) {
  try {
    if (user.role !== "ADMIN") return false;
    const fp = deviceFingerprint(user.id, ua);
    const known = await db.auditLog.findMany({ where: { action: "staff.device", targetId: user.id }, select: { detail: true }, take: 200 });
    if (known.some((k) => k.detail.startsWith(fp))) return false;
    const label = deviceLabel(ua);
    await db.auditLog.create({ data: { actorId: user.id, action: "staff.device", targetId: user.id, detail: `${fp} ${label}` } });
    if (!known.length) return false;
    return await post("security.staff_new_device", ":closed_lock_with_key: Staff sign-in from a new device", { staff: `@${user.username}`, device: label, "known devices": known.length });
  } catch (e) {
    warn("Slack staff-device check failed", e);
    return false;
  }
}

/** AI cover generation: failures in one fill at or above the threshold post once per day. */
export async function aiFailures(failed: number, stopped: string, now = new Date()) {
  try {
    if (failed < threshold("ai.provider_failure") && !/quota|limit/i.test(stopped)) return false;
    if ((await hit(`slack:ai-fail:${now.toISOString().slice(0, 10)}`, endOfUtcDay(now))) !== 1) return false;
    return await post("ai.provider_failure", ":robot_face: AI cover generation failing", { failed, stopped: stopped || "no", provider: "Workers AI" });
  } catch (e) {
    warn("Slack AI alert failed", e);
    return false;
  }
}

/** Sign-in email could not be sent: grouped by the dedup window. */
export function emailFailure(error: unknown) {
  notify("email.failure", ":email: Sign-in code email failed", { error: error instanceof Error ? error.name : "UnknownError" }, { dedupKey: "login-code" });
}

/** Refresh imports waiting, and open reports: each posts at most once per UTC day when at or above its threshold. */
export async function backlogs(now = new Date()) {
  const out: string[] = [];
  const day = now.toISOString().slice(0, 10);
  const waiting = await db.importJob.count({ where: { status: "QUEUED", createdAt: { lt: new Date(now.getTime() - 30 * 60_000) } } });
  let queued = 0;
  try {
    const { queueEnabled, redisCommand, REFRESH_QUEUE } = await import("@/lib/jobs/queue");
    if (queueEnabled()) queued = Number(await redisCommand(["LLEN", REFRESH_QUEUE])) || 0;
  } catch {
    queued = 0;
  }
  if (waiting + queued >= threshold("queue.backlog") && (await hit(`slack:backlog:${day}`, endOfUtcDay(now))) === 1)
    if (await post("queue.backlog", ":hourglass: Jobs waiting", { "imports queued over 30 min": waiting, "refresh runs queued": queued, threshold: threshold("queue.backlog") })) out.push("queue");
  const open = await db.report.count({ where: { status: "OPEN" } });
  if (open >= threshold("moderation.backlog") && (await hit(`slack:reports:${day}`, endOfUtcDay(now))) === 1)
    if (await post("moderation.backlog", ":shield: Open reports above the threshold", { "open reports": open, threshold: threshold("moderation.backlog"), queue: adminLink("/admin/queue") })) out.push("reports");
  return out;
}

/** Weekly business digest (Mondays): the same real counts over seven days. Zero is shown as zero. */
export async function weeklyDigest(now = new Date()) {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  const [users, signups, verified, reports, resolved, tickets, feedback, inquiries, events] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: since } } }),
    db.user.count({ where: { emailVerifiedAt: { gte: since } } }),
    db.report.count({ where: { createdAt: { gte: since } } }),
    db.report.count({ where: { status: { not: "OPEN" }, updatedAt: { gte: since } } }),
    db.supportTicket.count({ where: { createdAt: { gte: since } } }),
    db.supportTicket.count({ where: { subject: { equals: "Feedback", mode: "insensitive" }, createdAt: { gte: since } } }),
    db.supportTicket.count({ where: { subject: { equals: "Enterprise inquiry", mode: "insensitive" }, createdAt: { gte: since } } }),
    db.event.count({ where: { createdAt: { gte: since } } }),
  ]);
  return post("digest.weekly", ":chart_with_upwards_trend: Meet-Date-Party weekly digest (last 7 days)", {
    Users: users,
    "Sign-ups": signups,
    "Emails verified": verified,
    "Reports opened": reports,
    "Reports closed": resolved,
    "Support requests": tickets,
    "Events added": events,
    Feedback: feedback,
    "Enterprise inquiries": inquiries,
  });
}

/** Member-count milestone: posts once per multiple of the step. */
export async function milestone(now = new Date()) {
  const step = threshold("growth.milestone");
  if (step <= 0) return false;
  const users = await db.user.count();
  const reached = Math.floor(users / step) * step;
  if (reached <= 0) return false;
  if ((await hit(`slack:milestone:${reached}`, new Date(now.getTime() + 400 * 86_400_000))) !== 1) return false;
  return post("growth.milestone", ":tada: Member milestone", { members: users, milestone: reached });
}
