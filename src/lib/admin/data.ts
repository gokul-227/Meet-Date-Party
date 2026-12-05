// Data operations: refresh JobRun history and "run now", SerpApi monthly usage. Sources, imports and duplicates
// are served by the admin-sources API (src/lib/discovery/handlers/sources.ts).
import { db } from "@/lib/db";
import { jsonLog } from "@/lib/aggregation/pipeline";
import { HttpError } from "@/lib/security";
import { type Actor, paged, paging, writeAudit } from "./core";

export async function jobRuns(f: { page?: number; take?: number; status?: string }) {
  const p = paging(f);
  const where = { kind: "refresh", status: f.status || undefined };
  const [rows, total] = await Promise.all([
    db.jobRun.findMany({ where, orderBy: { startedAt: "desc" }, take: p.take, skip: p.skip }),
    db.jobRun.count({ where }),
  ]);
  return paged(rows, total, p);
}

export async function runRefreshNow(actor: Actor, reason = "", via = "console") {
  const { executeRun, startRun } = await import("@/lib/jobs/refresh");
  const run = await startRun(via === "slack" ? "slack" : "admin");
  if (!run) throw new HttpError(409, "A refresh job is already running.");
  void executeRun(run.id).catch((e) => jsonLog("error", "admin refresh job failed", { runId: run.id, error: (e as Error).message }));
  await writeAudit(actor, "admin.job.run", run.id, reason, via);
  return { ok: true, runId: run.id };
}

export async function serpApiUsage(now = new Date()) {
  const month = now.toISOString().slice(0, 7);
  const rows = await db.dataSource.findMany({ where: { connector: "serpapi-google-events" }, select: { key: true, enabled: true, config: true, lastSyncAt: true } });
  return rows.map((s) => {
    const c = s.config as { _usage?: { month?: string; searches?: number }; monthlyCap?: number };
    return { key: s.key, enabled: s.enabled, month, searches: c._usage?.month === month ? (c._usage.searches ?? 0) : 0, cap: c.monthlyCap ?? 250, lastSyncAt: s.lastSyncAt };
  });
}
