import { stripeTestKey } from "../../modules/dating/src/server/launch";
// /mdp subcommands: the admin console, from Slack (mirrors RAP app/domains/slack/commands.py).
//
// Each handler runs as the linked ADMIN account against the same tables and rules as the admin console
// (admin-v2 / admin-sources / legacy admin actions), and writes the same audit rows, with "via slack" in the
// detail. Commands marked `confirm` answer first with a Block Kit Confirm / Cancel prompt (slack-security.ts)
// and run only once the same Slack user clicks Confirm.
//
// The command table in docs/ops/SLACK.md is the reference; tests/slack-commands.test.ts fails if a command is
// missing there.
import type { Prisma, Role, User } from "@prisma/client";
import { db } from "@/lib/db";
import { liftSuspensions, recordSuspension } from "@/lib/suspensions";
import { audit } from "@/lib/security";
import { notifySecurity } from "@/lib/slack";
import { collectDigest, formatDigest } from "@/lib/slack-digest";
import { DEPLOY_KEY, gitSha, pct, seoReport, usage } from "@/lib/slack-ops";
import { SETTING_SCHEMAS } from "@/lib/discovery/admin-config";
import { activeJob, countActiveJobs, createJob, jsonLog, reapOrphanJobs, runJob, withSourceLock } from "@/lib/aggregation/pipeline";

export const DEFAULT_REASON = "Slack /mdp";

export class UsageError extends Error {}

export type Ctx = { user: User; slackUserId: string };
type Handler = (ctx: Ctx, args: string[]) => Promise<string>;

export type Command = {
  name: string;
  usage: string;
  help: string;
  handler: Handler;
  confirm: boolean;
  minArgs: number;
  aliases: string[];
};

export const REGISTRY = new Map<string, Command>();
export const COMMANDS: Command[] = [];

function command(name: string, usage: string, help: string, handler: Handler, opts: { confirm?: boolean; minArgs?: number; aliases?: string[] } = {}) {
  const c: Command = { name, usage, help, handler, confirm: !!opts.confirm, minArgs: opts.minArgs ?? 0, aliases: opts.aliases ?? [] };
  COMMANDS.push(c);
  REGISTRY.set(name, c);
  for (const a of c.aliases) REGISTRY.set(a, c);
}

/** Shell-like split: "a 'b c'" -> ["a", "b c"]. Smart quotes from Slack are treated as plain quotes. */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  const norm = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  for (let m; (m = re.exec(norm)); ) out.push(m[1] ?? m[2] ?? m[3]!);
  return out;
}

/** Longest matching command name (two words, then one) and its arguments. */
export function parse(text: string): { cmd: Command | null; args: string[] } {
  const words = tokenize(text.trim());
  for (const n of [2, 1]) {
    if (words.length >= n) {
      const c = REGISTRY.get(words.slice(0, n).join(" ").toLowerCase());
      if (c) return { cmd: c, args: words.slice(n) };
    }
  }
  return { cmd: null, args: words };
}

// ── formatting ──

const fmt = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "—";
  if (v instanceof Date) return v.toISOString().slice(0, 16).replace("T", " ");
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v).slice(0, 160);
};

function rows<T extends Record<string, unknown>>(items: T[], keys: (keyof T)[], title: string, limit = 15) {
  if (!items.length) return `*${title}*: nothing found.`;
  const lines = [`*${title}* (${items.length}${items.length > limit ? "+" : ""})`];
  for (const it of items.slice(0, limit)) lines.push("• " + keys.map((k) => fmt(it[k])).join(" · "));
  if (items.length > limit) lines.push(`_…${items.length - limit} more; open the admin console for the rest._`);
  return lines.join("\n");
}

const kv = (title: string, o: Record<string, unknown>) => [`*${title}*`, ...Object.entries(o).map(([k, v]) => `• *${k}*: ${fmt(v)}`)].join("\n");
const money = (cents: number, cur = "EUR") => `${(cents / 100).toFixed(2)} ${cur.toUpperCase()}`;
const reasonOf = (args: string[], from: number) => args.slice(from).join(" ").trim() || DEFAULT_REASON;
const via = (reason: string) => `${reason} (via slack)`;

async function findUser(ref: string) {
  const r = ref.trim().replace(/^@/, "").replace(/^<mailto:([^|>]+).*>$/, "$1");
  const u = await db.user.findFirst({ where: { OR: [{ id: r }, { email: r.toLowerCase() }, { username: r.toLowerCase() }] } });
  if (!u) throw new UsageError(`No account matches \`${ref}\`.`);
  return u;
}

function notSelf(ctx: Ctx, u: User) {
  if (u.id === ctx.user.id) throw new UsageError("You cannot do this to your own admin account.");
}

async function findSource(ref: string) {
  const s = await db.dataSource.findFirst({ where: { OR: [{ id: ref }, { key: ref }] } });
  if (!s) throw new UsageError(`No data source \`${ref}\`. Try \`/mdp sources list\`.`);
  return s;
}

// ── Stripe (test mode, read-mostly; refunds need confirmation) ──

async function stripe<T>(path: string, form?: Record<string, string>): Promise<T> {
  const key = stripeTestKey();
  if (!key) throw new UsageError("Test billing needs setup.");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: form ? new URLSearchParams(form) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new UsageError(`Stripe: ${data.error?.message ?? res.status}`);
  return data;
}

// ═════════════════════════ Dashboard ═════════════════════════

command("status", "", "Database, last refresh job, deploy SHA, uptime", async () => {
  const t0 = Date.now();
  await db.$queryRaw`SELECT 1`;
  const dbMs = Date.now() - t0;
  const [run, running] = await Promise.all([
    db.jobRun.findFirst({ where: { kind: "refresh" }, orderBy: { startedAt: "desc" } }),
    reapOrphanJobs().catch(() => 0).then(() => countActiveJobs()),
  ]);
  return kv(":large_green_circle: Status", {
    database: `ok (${dbMs} ms)`,
    "last refresh job": run ? `${run.status} at ${fmt(run.startedAt)} (${run.created} created, ${run.failed} failed)` : "never",
    "imports running": running,
    "git SHA": gitSha().slice(0, 12) || "unknown",
    uptime: `${Math.round(process.uptime() / 60)} min`,
    memory: `${Math.round(process.memoryUsage().rss / 1048576)} MB RSS`,
  });
}, { aliases: ["health"] });

command("stats", "", "Platform totals (console dashboard)", async () => {
  const now = new Date();
  const [users, admins, suspended, events, venues, communities, reports, sources] = await Promise.all([
    db.user.count(), db.user.count({ where: { role: "ADMIN" } }), db.user.count({ where: { suspended: true } }),
    db.event.count({ where: { status: "PUBLISHED", schedule: { effectiveEnd: { gt: now } } } }), db.venue.count({ where: { status: "ACTIVE" } }),
    db.community.count({ where: { removed: false } }), db.report.count({ where: { status: "OPEN" } }), db.dataSource.count({ where: { enabled: true } }),
  ]);
  return kv(":bar_chart: Stats", { users, admins, suspended, "upcoming events": events, "active venues": venues, communities, "open reports": reports, "enabled sources": sources });
}, { aliases: ["overview"] });

command("kpis", "", "KPI digest now (users, sign-ups, subscriptions, payments, review queues)", async () => {
  const { text, fields } = formatDigest(await collectDigest(db));
  return kv(text, fields);
});

command("deploy status", "", "Live git SHA (/api/version) and when it was deployed; read-only", async () => {
  const s = await db.platformSetting.findUnique({ where: { key: DEPLOY_KEY } });
  const v = (s?.value ?? {}) as { sha?: string; at?: string; previous?: string };
  return kv(":rocket: Deploy", { "running SHA": gitSha() || "unknown", "recorded SHA": v.sha, "deployed at": v.at, previous: v.previous, version: `${process.env.APP_URL ?? ""}/api/version` });
}, { aliases: ["deploy"] });

// ═════════════════════════ Users ═════════════════════════

command("users find", "<email or name>", "Search accounts", async (_c, a) => {
  const q = a.join(" ");
  const list = await db.user.findMany({
    where: { OR: [{ email: { contains: q, mode: "insensitive" } }, { username: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] },
    take: 20, orderBy: { createdAt: "desc" }, select: { id: true, username: true, email: true, role: true, suspended: true },
  });
  return rows(list, ["id", "username", "email", "role", "suspended"], `Accounts matching "${q}"`);
}, { minArgs: 1 });

command("users view", "<id|email|username>", "One account", async (_c, a) => {
  const u = await findUser(a[0]!);
  const [sessions, subs, reports, slack] = await Promise.all([
    db.session.count({ where: { userId: u.id, expiresAt: { gt: new Date() } } }),
    db.subscription.count({ where: { subscriberId: u.id, status: "ACTIVE" } }),
    db.report.count({ where: { targetId: u.id } }),
    db.slackIdentity.count({ where: { userId: u.id } }),
  ]);
  return kv(`@${u.username}`, { id: u.id, email: u.email, role: u.role, suspended: u.suspended, verified: u.emailVerifiedAt, created: u.createdAt, "active sessions": sessions, "active subscriptions": subs, "reports against": reports, "Slack links": slack });
}, { minArgs: 1 });

command("users suspended", "", "Suspended accounts", async () =>
  rows(await db.user.findMany({ where: { suspended: true }, take: 30, orderBy: { updatedAt: "desc" }, select: { id: true, username: true, role: true, updatedAt: true } }), ["id", "username", "role", "updatedAt"], "Suspended accounts"));

command("users suspend", "<id|email> [reason]", "Suspend and sign out", async (c, a) => {
  const u = await findUser(a[0]!);
  notSelf(c, u);
  if (u.role === "ADMIN") throw new UsageError("Demote an admin before suspending it.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: u.id }, data: { suspended: true } });
    await tx.session.deleteMany({ where: { userId: u.id } });
    await recordSuspension(tx, u.id, a.slice(1).join(" "), c.user.id);
  });
  await audit(c.user.id, "admin.user.suspend", u.id, via(reasonOf(a, 1)));
  notifySecurity("Account suspended (sessions revoked)", { user: u.id, by: `@${c.user.username}`, via: "slack" });
  return `:no_entry: @${u.username} suspended and signed out.`;
}, { confirm: true, minArgs: 1 });

command("users unsuspend", "<id|email> [reason]", "Reactivate an account", async (c, a) => {
  const u = await findUser(a[0]!);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: u.id }, data: { suspended: false } });
    await liftSuspensions(tx, u.id);
  });
  await audit(c.user.id, "admin.user.unsuspend", u.id, via(reasonOf(a, 1)));
  return `:white_check_mark: @${u.username} reactivated.`;
}, { minArgs: 1 });

command("users signout", "<id|email> [reason]", "Revoke every session", async (c, a) => {
  const u = await findUser(a[0]!);
  const n = await db.session.deleteMany({ where: { userId: u.id } });
  await audit(c.user.id, "admin.user.signout", u.id, via(reasonOf(a, 1)));
  notifySecurity("Sessions revoked", { user: u.id, sessions: n.count, by: `@${c.user.username}`, via: "slack" });
  return `:door: Revoked ${n.count} session(s) of @${u.username}.`;
}, { confirm: true, minArgs: 1 });

command("users role", "<id|email> <SUBSCRIBER|CREATOR|ADMIN> [reason]", "Change account role", async (c, a) => {
  const u = await findUser(a[0]!);
  notSelf(c, u);
  const role = (a[1] ?? "").toUpperCase() as Role;
  if (!["SUBSCRIBER", "CREATOR", "ADMIN"].includes(role)) throw new UsageError("Role must be SUBSCRIBER, CREATOR or ADMIN.");
  if ((role === "ADMIN" || u.role === "ADMIN") && c.user.staffRole !== "OWNER") throw new UsageError("Only an owner can grant or remove staff access.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: u.id }, data: { role, staffRole: role === "ADMIN" ? (u.role === "ADMIN" ? undefined : "SUPPORT") : null } });
    if (role === "SUBSCRIBER")
      await tx.subscription.updateMany({ where: { creatorId: u.id, status: { in: ["ACTIVE", "CANCELED"] } }, data: { renew: false, status: "CANCELED" } });
  });
  await audit(c.user.id, "admin.user.role", u.id, via(`${u.role} -> ${role}: ${reasonOf(a, 2)}`));
  notifySecurity("Role changed", { user: u.id, from: u.role, to: role, by: `@${c.user.username}`, via: "slack" });
  return `:busts_in_silhouette: @${u.username}: ${u.role} → ${role}.`;
}, { confirm: true, minArgs: 2 });

command("users delete", "<id|email>", "Permanently delete an account", async (c, a) => {
  const u = await findUser(a[0]!);
  notSelf(c, u);
  if (u.role === "ADMIN") throw new UsageError("Demote an admin before deleting it.");
  try {
    await db.$transaction([db.slackIdentity.deleteMany({ where: { userId: u.id } }), db.user.delete({ where: { id: u.id } })]);
  } catch {
    throw new UsageError(`@${u.username} has payments, reports or owned content that must be kept; suspend instead.`);
  }
  await audit(c.user.id, "admin.user.delete", u.id, via(`@${u.username}`));
  notifySecurity("Account deleted", { user: u.id, by: `@${c.user.username}`, via: "slack" });
  return `:wastebasket: @${u.username} deleted.`;
}, { confirm: true, minArgs: 1 });

// ═════════════════════════ Moderation ═════════════════════════

command("reports queue", "", "Open moderation reports", async () =>
  rows(await db.report.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 30, select: { id: true, targetType: true, targetId: true, reason: true, createdAt: true } }),
    ["id", "targetType", "targetId", "reason", "createdAt"], "Open reports"), { aliases: ["moderation queue", "reports"] });

command("reports history", "", "Decided reports", async () =>
  rows(await db.report.findMany({ where: { status: { not: "OPEN" } }, orderBy: { updatedAt: "desc" }, take: 20, select: { id: true, targetType: true, status: true, resolution: true, updatedAt: true } }),
    ["id", "targetType", "status", "resolution", "updatedAt"], "Decided reports"));

command("reports resolve", "<id> <NONE|REMOVE_CONTENT|SUSPEND_USER> [note]", "Resolve a report (same rules as the console)", async (c, a) => {
  const { REPORT_TARGETS, removeTarget, targetOwner } = await import("@/lib/discovery/handlers/admin");
  const r = await db.report.findUnique({ where: { id: a[0]! } });
  if (!r) throw new UsageError("Report not found.");
  if (r.status !== "OPEN") throw new UsageError("Report is already closed.");
  const action = (a[1] ?? "").toUpperCase();
  if (!["NONE", "REMOVE_CONTENT", "SUSPEND_USER"].includes(action)) throw new UsageError("Action must be NONE, REMOVE_CONTENT or SUSPEND_USER.");
  const type = r.targetType as (typeof REPORT_TARGETS)[number];
  const targetId = r.targetId ?? r.postId;
  if (action !== "NONE") {
    if (!targetId || !REPORT_TARGETS.includes(type)) throw new UsageError("Report has no actionable target.");
    if (action === "REMOVE_CONTENT") await removeTarget(type, targetId);
    if (action === "SUSPEND_USER") {
      const owner = await targetOwner(type, targetId);
      if (!owner) throw new UsageError("No owner to suspend for this target.");
      const ou = await db.user.findUnique({ where: { id: owner }, select: { role: true } });
      if (ou?.role === "ADMIN") throw new UsageError("Administrators cannot be suspended here.");
      await removeTarget("USER", owner, { reason: a.slice(2).join(" "), actorId: c.user.id });
      await audit(c.user.id, "admin.user.suspend", owner, via(`report ${r.id}`));
    }
  }
  const note = a.slice(2).join(" ");
  const resolution = `${action}${note ? ": " + note : ""}`;
  await db.report.update({ where: { id: r.id }, data: { reviewerId: c.user.id, status: "RESOLVED", resolution } });
  await audit(c.user.id, "admin.report.resolve", r.id, via(`${type}:${targetId ?? ""} ${resolution}`));
  return `:white_check_mark: Report ${r.id} resolved (${action}).`;
}, { confirm: true, minArgs: 2, aliases: ["moderation resolve"] });

command("reports dismiss", "<id> [note]", "Dismiss a report", async (c, a) => {
  const r = await db.report.findUnique({ where: { id: a[0]! } });
  if (!r) throw new UsageError("Report not found.");
  if (r.status !== "OPEN") throw new UsageError("Report is already closed.");
  const note = a.slice(1).join(" ");
  await db.report.update({ where: { id: r.id }, data: { reviewerId: c.user.id, status: "DISMISSED", resolution: `DISMISSED${note ? ": " + note : ""}` } });
  await audit(c.user.id, "admin.report.dismiss", r.id, via(note || DEFAULT_REASON));
  return `Report ${r.id} dismissed.`;
}, { minArgs: 1 });

// ═════════════════════════ Discovery: events, venues, communities ═════════════════════════

command("events search", "<query>", "Find events (hidden ones included)", async (_c, a) =>
  rows(await db.event.findMany({ where: { title: { contains: a.join(" "), mode: "insensitive" } }, orderBy: { startsAt: "asc" }, take: 20, select: { id: true, title: true, status: true, visibility: true, startsAt: true } }),
    ["id", "title", "status", "visibility", "startsAt"], "Events"), { minArgs: 1 });

async function eventAction(c: Ctx, id: string, data: Prisma.EventUpdateInput, action: string) {
  const ev = await db.event.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!ev) throw new UsageError("Event not found.");
  await db.event.update({ where: { id }, data });
  await audit(c.user.id, `admin.event.${action}`, id, via(DEFAULT_REASON));
  return `Event "${ev.title}" ${action === "hide" ? "hidden" : action === "unhide" ? "visible again" : action}.`;
}
command("events hide", "<event id>", "Hide an event from listings and search", (c, a) => eventAction(c, a[0]!, { visibility: "UNLISTED" }, "hide"), { minArgs: 1 });
command("events unhide", "<event id>", "Show a hidden event", (c, a) => eventAction(c, a[0]!, { visibility: "PUBLIC" }, "unhide"), { minArgs: 1 });
command("events delete", "<event id>", "Delete an event", async (c, a) => {
  const ev = await db.event.findUnique({ where: { id: a[0]! }, select: { id: true, title: true } });
  if (!ev) throw new UsageError("Event not found.");
  await db.$transaction([
    db.savedItem.deleteMany({ where: { targetType: "EVENT", targetId: ev.id } }),
    db.sourceRecord.deleteMany({ where: { entityType: "EVENT", entityId: ev.id } }),
    db.event.delete({ where: { id: ev.id } }),
  ]);
  await audit(c.user.id, "admin.event.delete", ev.id, via(ev.title));
  return `:wastebasket: Event "${ev.title}" deleted.`;
}, { confirm: true, minArgs: 1 });

command("venues search", "<query>", "Find venues (hidden ones included)", async (_c, a) =>
  rows(await db.venue.findMany({ where: { name: { contains: a.join(" "), mode: "insensitive" } }, take: 20, select: { id: true, name: true, status: true, category: true } }),
    ["id", "name", "status", "category"], "Venues"), { minArgs: 1, aliases: ["venues"] });

async function venueStatus(c: Ctx, id: string, status: "HIDDEN" | "ACTIVE") {
  const v = await db.venue.findUnique({ where: { id }, select: { name: true } });
  if (!v) throw new UsageError("Venue not found.");
  await db.venue.update({ where: { id }, data: { status } });
  await audit(c.user.id, `admin.venue.${status === "HIDDEN" ? "hide" : "unhide"}`, id, via(DEFAULT_REASON));
  return `Venue "${v.name}" is now ${status}.`;
}
command("venues hide", "<venue id>", "Hide a venue", (c, a) => venueStatus(c, a[0]!, "HIDDEN"), { minArgs: 1 });
command("venues unhide", "<venue id>", "Show a hidden venue", (c, a) => venueStatus(c, a[0]!, "ACTIVE"), { minArgs: 1 });

command("communities search", "<query>", "Find communities (removed ones included)", async (_c, a) =>
  rows(await db.community.findMany({ where: { name: { contains: a.join(" "), mode: "insensitive" } }, take: 20, select: { id: true, name: true, memberCount: true, removed: true } }),
    ["id", "name", "memberCount", "removed"], "Communities"), { minArgs: 1, aliases: ["communities"] });

async function communityRemoved(c: Ctx, id: string, removed: boolean) {
  const m = await db.community.findUnique({ where: { id }, select: { name: true } });
  if (!m) throw new UsageError("Community not found.");
  await db.community.update({ where: { id }, data: { removed } });
  await audit(c.user.id, `admin.community.${removed ? "remove" : "restore"}`, id, via(DEFAULT_REASON));
  return `Community "${m.name}" ${removed ? "hidden" : "restored"}.`;
}
command("communities hide", "<community id>", "Hide (remove) a community", (c, a) => communityRemoved(c, a[0]!, true), { minArgs: 1 });
command("communities unhide", "<community id>", "Restore a hidden community", (c, a) => communityRemoved(c, a[0]!, false), { minArgs: 1 });

// ═════════════════════════ Data: sources, imports, refresh job ═════════════════════════

command("sources list", "", "Data sources, schedule and state", async () =>
  rows(await db.dataSource.findMany({ orderBy: { key: "asc" }, select: { key: true, enabled: true, lastStatus: true, lastSyncAt: true, syncIntervalMinutes: true } }),
    ["key", "enabled", "lastStatus", "lastSyncAt", "syncIntervalMinutes"], "Data sources", 40), { aliases: ["sources"] });

command("sources run", "<key> [reason]", "Run an import now", async (c, a) => {
  const s = await findSource(a[0]!);
  if (await activeJob(s.id)) throw new UsageError("An import for this source is already running.");
  const job = await createJob(s.id, {}, c.user.id);
  void withSourceLock(s.key, () => runJob(job.id, jsonLog))
    .then(async ({ locked }) => {
      // Lock taken by another run: close the row instead of leaving it QUEUED (it used to count as "running").
      if (!locked) await db.importJob.update({ where: { id: job.id }, data: { status: "FAILED", error: "Another import of this source is running.", finishedAt: new Date() } });
    })
    .catch(async (e) => {
      jsonLog("error", "slack run-now failed", { jobId: job.id, error: (e as Error).message });
      await db.importJob.update({ where: { id: job.id }, data: { status: "FAILED", error: (e as Error).message.slice(0, 1000), finishedAt: new Date() } }).catch(() => {});
    });
  await audit(c.user.id, "admin.source.run", s.id, via(reasonOf(a, 1)));
  return `:arrow_forward: Import of \`${s.key}\` started (job ${job.id}). \`/mdp imports runs\` shows the result.`;
}, { minArgs: 1 });

async function sourceEnabled(c: Ctx, a: string[], enabled: boolean) {
  const s = await findSource(a[0]!);
  await db.dataSource.update({ where: { id: s.id }, data: { enabled } });
  await audit(c.user.id, `admin.source.${enabled ? "resume" : "pause"}`, s.id, via(reasonOf(a, 1)));
  return `\`${s.key}\` ${enabled ? "resumed" : "paused"}.`;
}
command("sources pause", "<key> [reason]", "Stop scheduling a source", (c, a) => sourceEnabled(c, a, false), { minArgs: 1 });
command("sources resume", "<key> [reason]", "Resume a source", (c, a) => sourceEnabled(c, a, true), { minArgs: 1 });

command("imports runs", "[status]", "Latest import runs", async (_c, a) => {
  const list = await db.importJob.findMany({ where: a[0] ? { status: a[0].toUpperCase() } : {}, orderBy: { createdAt: "desc" }, take: 20, include: { source: { select: { key: true } } } });
  return rows(list.map((j) => ({ ...j, src: j.source.key })), ["id", "src", "status", "created", "updated", "failed", "createdAt"], "Import runs");
}, { aliases: ["imports"] });

command("imports failures", "", "Failed import runs (last 7 days)", async () => {
  const list = await db.importJob.findMany({ where: { status: "FAILED", createdAt: { gte: new Date(Date.now() - 7 * 86400_000) } }, orderBy: { createdAt: "desc" }, take: 20, include: { source: { select: { key: true } } } });
  return rows(list.map((j) => ({ ...j, src: j.source.key, reason: j.error.split("\n")[0] })), ["id", "src", "reason", "createdAt"], "Failed imports");
});

command("jobs status", "", "Refresh job (cleanup + import slice) runs", async () =>
  rows(await db.jobRun.findMany({ where: { kind: "refresh" }, orderBy: { startedAt: "desc" }, take: 10 }), ["id", "status", "startedAt", "eventsDeleted", "units", "created", "failed"], "Refresh job runs"), { aliases: ["jobs"] });

command("jobs run", "", "Start the refresh job now (Retry)", async (c) => {
  const { executeRun, startRun } = await import("@/lib/jobs/refresh");
  const run = await startRun("slack");
  if (!run) return "A refresh job is already running.";
  void executeRun(run.id).catch((e) => jsonLog("error", "slack refresh job failed", { runId: run.id, error: (e as Error).message }));
  await audit(c.user.id, "admin.job.run", run.id, via(DEFAULT_REASON));
  return `:arrow_forward: Refresh job ${run.id} started.`;
}, { aliases: ["jobs retry"] });

// ═════════════════════════ Billing (Stripe test mode) ═════════════════════════

type StripeList<T> = { data: T[]; has_more: boolean };

command("billing plans", "", "Stripe prices and creator membership tiers", async () => {
  const prices = await stripe<StripeList<{ id: string; unit_amount: number | null; currency: string; recurring: { interval: string } | null; active: boolean; nickname: string | null }>>("prices?active=true&limit=20");
  const tiers = await db.membershipTier.count();
  return rows(prices.data.map((p) => ({ id: p.id, name: p.nickname, price: money(p.unit_amount ?? 0, p.currency), every: p.recurring?.interval ?? "one-off" })), ["id", "name", "price", "every"], `Stripe prices (creator tiers in MDP: ${tiers})`);
}, { aliases: ["billing prices"] });

command("billing subs", "[status]", "Stripe subscriptions, plus MDP creator subscriptions", async (_c, a) => {
  const status = (a[0] ?? "active").toLowerCase();
  const subs = await stripe<StripeList<{ id: string; status: string; customer: string; current_period_end?: number; items: { data: { price: { id: string } }[] } }>>(`subscriptions?status=${encodeURIComponent(status)}&limit=20`);
  const local = await db.subscription.groupBy({ by: ["status"], _count: true });
  return rows(subs.data.map((s) => ({ id: s.id, status: s.status, price: s.items.data[0]?.price.id, renews: s.current_period_end ? new Date(s.current_period_end * 1000) : null })), ["id", "status", "price", "renews"], `Stripe subscriptions (${status})`)
    + `\nMDP creator subscriptions: ${local.map((l) => `${l.status} ${l._count}`).join(", ") || "none"}`;
}, { aliases: ["billing subscriptions"] });

command("billing revenue", "", "Revenue: Stripe charges in the last 30 days, MDP payments", async () => {
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const ch = await stripe<StripeList<{ amount: number; amount_refunded: number; currency: string; paid: boolean; status: string }>>(`charges?limit=100&created[gte]=${since}`);
  const byCur: Record<string, { gross: number; refunded: number; n: number }> = {};
  for (const c of ch.data.filter((c) => c.paid && c.status === "succeeded")) {
    const x = (byCur[c.currency] ??= { gross: 0, refunded: 0, n: 0 });
    x.gross += c.amount; x.refunded += c.amount_refunded; x.n++;
  }
  const local = await db.paymentTransaction.aggregate({ where: { status: "SUCCEEDED", createdAt: { gte: new Date(since * 1000) } }, _sum: { amountCents: true }, _count: true });
  const out: Record<string, unknown> = {};
  for (const [cur, x] of Object.entries(byCur)) out[`Stripe ${cur.toUpperCase()}`] = `${x.n} charges, gross ${money(x.gross, cur)}, refunded ${money(x.refunded, cur)}${ch.has_more ? " (first 100)" : ""}`;
  if (!Object.keys(out).length) out.Stripe = "no charges";
  out["MDP payments"] = `${local._count}, ${money(local._sum.amountCents ?? 0, "EUR")}`;
  return kv(":moneybag: Revenue (30 days)", out);
}, { aliases: ["revenue"] });

command("billing refund", "<charge or payment_intent id> [amount cents] [reason]", "Refund through Stripe (test mode)", async (c, a) => {
  const id = a[0]!;
  if (!/^(ch|py|pi)_[A-Za-z0-9]+$/.test(id)) throw new UsageError("Give a Stripe charge (ch_…) or payment intent (pi_…) id.");
  const amount = a[1] && /^\d+$/.test(a[1]) ? a[1] : undefined;
  const form: Record<string, string> = { [id.startsWith("pi_") ? "payment_intent" : "charge"]: id, "metadata[via]": "slack /mdp", "metadata[admin]": c.user.username };
  if (amount) form.amount = amount;
  const r = await stripe<{ id: string; amount: number; currency: string; status: string }>("refunds", form);
  await audit(c.user.id, "admin.billing.refund", id, via(`${r.id} ${r.amount} ${r.currency} ${reasonOf(a, amount ? 2 : 1)}`));
  const { notifyPayment } = await import("@/lib/slack");
  notifyPayment("refund issued from Slack", { refund: r.id, amount: money(r.amount, r.currency), by: `@${c.user.username}` });
  return `:leftwards_arrow_with_hook: Refund ${r.id}: ${money(r.amount, r.currency)} (${r.status}).`;
}, { confirm: true, minArgs: 1 });

// ═════════════════════════ Platform: flags, announcements, SEO, usage ═════════════════════════

const FLAG_KEYS = Object.entries(SETTING_SCHEMAS).filter(([, s]) => s.safeParse(true).success).map(([k]) => k);

command("flags list", "", "Feature flags (boolean platform settings)", async () => {
  const set = await db.platformSetting.findMany({ where: { key: { in: FLAG_KEYS } } });
  const val = new Map(set.map((s) => [s.key, s.value]));
  return ["*Feature flags*", ...FLAG_KEYS.map((k) => `• \`${k}\`: ${val.has(k) ? fmt(val.get(k)) : "default"}`)].join("\n");
}, { aliases: ["flags"] });

command("flags set", "<name> <on|off|default> [reason]", "Override a feature flag", async (c, a) => {
  const key = a[0]!;
  if (!FLAG_KEYS.includes(key)) throw new UsageError(`Unknown flag. Flags: ${FLAG_KEYS.join(", ")}`);
  const v = (a[1] ?? "").toLowerCase();
  if (!["on", "off", "default"].includes(v)) throw new UsageError("Value must be on, off or default.");
  if (v === "default") await db.platformSetting.deleteMany({ where: { key } });
  else await db.platformSetting.upsert({ where: { key }, create: { key, value: v === "on", updatedBy: c.user.id }, update: { value: v === "on", updatedBy: c.user.id } });
  await audit(c.user.id, "admin.config.update", key, via(`${v}: ${reasonOf(a, 2)}`));
  notifySecurity("Feature flag changed", { flag: key, value: v, by: `@${c.user.username}`, via: "slack" });
  return `Flag \`${key}\` → ${v}.`;
}, { confirm: true, minArgs: 2 });

const BANNER = "site.maintenanceBanner";
command("announce list", "", "The site banner currently shown", async () => {
  const s = await db.platformSetting.findUnique({ where: { key: BANNER } });
  return typeof s?.value === "string" && s.value ? `*Banner*: ${s.value}` : "No banner is shown.";
}, { aliases: ["announce"] });

command("announce create", "<text>", "Show a banner to every visitor", async (c, a) => {
  const text = a.join(" ").trim().slice(0, 300);
  await db.platformSetting.upsert({ where: { key: BANNER }, create: { key: BANNER, value: text, updatedBy: c.user.id }, update: { value: text, updatedBy: c.user.id } });
  await audit(c.user.id, "admin.config.update", BANNER, via(text));
  return `:mega: Banner is live: ${text}`;
}, { confirm: true, minArgs: 1, aliases: ["broadcast"] });

command("announce end", "", "Take the banner down", async (c) => {
  await db.platformSetting.deleteMany({ where: { key: BANNER } });
  await audit(c.user.id, "admin.config.update", BANNER, via("cleared"));
  return "Banner removed.";
});

command("seo", "", "Sitemap counts and IndexNow status", async () => kv(":mag: SEO", await seoReport()), { aliases: ["seo status"] });

command("usage", "", "Usage: database size, server disk, event search lookups", async () =>
  ["*Usage*", ...(await usage()).map((u) => `• ${pct(u) >= 90 ? ":red_circle:" : pct(u) >= 70 ? ":large_orange_circle:" : ":large_green_circle:"} ${u.name}: ${u.used} / ${u.limit} ${u.unit} (${pct(u)}%)`)].join("\n"));

// ═════════════════════════ Compliance ═════════════════════════

command("audit", "[action prefix]", "Audit log", async (_c, a) => {
  const list = await db.auditLog.findMany({ where: a[0] ? { action: { startsWith: a[0] } } : {}, orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { username: true } } } });
  return rows(list.map((r) => ({ ...r, who: r.actor?.username })), ["createdAt", "who", "action", "targetId", "detail"], "Audit log");
}, { aliases: ["audit log"] });

command("security", "", "Security events: role changes, sign-outs, suspensions, Slack links and refusals", async () => {
  const list = await db.auditLog.findMany({
    where: { OR: [{ action: { in: ["admin.user.role", "admin.user.signout", "admin.user.suspend", "admin.user.delete", "admin.config.update"] } }, { action: { startsWith: "slack." } }, { action: { startsWith: "user.role" } }], NOT: { action: "slack.command" } },
    orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { username: true } } },
  });
  return rows(list.map((r) => ({ ...r, who: r.actor?.username })), ["createdAt", "who", "action", "targetId", "detail"], "Security events");
});

// ── help ──

export const MODULE_ORDER = ["status", "stats", "kpis", "deploy", "users", "reports", "events", "venues", "communities", "sources", "imports", "jobs", "billing", "flags", "announce", "seo", "usage", "audit", "security"];

export function helpText(module?: string) {
  if (module) {
    const m = module.toLowerCase();
    const list = COMMANDS.filter((c) => c.name.split(" ")[0] === m);
    if (!list.length) return `No module \`${m}\`. Modules: ${MODULE_ORDER.join(", ")}`;
    return [`*/mdp ${m}*`, ...list.map((c) => `• \`/mdp ${c.name}${c.usage ? " " + c.usage : ""}\` ${c.help}${c.confirm ? " _(asks to confirm)_" : ""}`)].join("\n");
  }
  return [
    "*/mdp* — the Meet-Date-Party admin console in Slack",
    "`/mdp help <module>` lists a module's commands. Modules: " + MODULE_ORDER.map((m) => `\`${m}\``).join(" "),
    "`/mdp link <code>` (code from admin.meet-date-party.com › Platform › Integrations), `/mdp whoami`, `/mdp unlink`",
    "Destructive and monetary commands ask for confirmation first. Every command is written to the audit log.",
  ].join("\n");
}
