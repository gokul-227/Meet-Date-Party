// Aggregation worker (ADR-007): every WORKER_INTERVAL_SECONDS (default 60) it picks enabled sources whose
// nextSyncAt is due and runs each under pg_try_advisory_xact_lock(hashtext(key)), so several workers never run
// the same source twice. SIGTERM/SIGINT stop new work and abort the running import gracefully. JSON logs.
import { db } from "@/lib/db";
import { createJob, jsonLog, runJob, withSourceLock, activeJob } from "@/lib/aggregation/pipeline";
import { maybeSendDigest } from "@/lib/slack-digest";
import { captureJobFailure, flushSentry, initWorkerSentry } from "@/lib/sentry-node";

initWorkerSentry("worker");

const interval = Math.max(5, Number(process.env.WORKER_INTERVAL_SECONDS ?? 60) || 60) * 1000;
const ctrl = new AbortController();
let stopping = false;
let wake: (() => void) | null = null;

function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  jsonLog("info", "worker stopping", { signal });
  ctrl.abort();
  wake?.();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

async function tick() {
  const due = await db.dataSource.findMany({
    where: { enabled: true, OR: [{ nextSyncAt: null }, { nextSyncAt: { lte: new Date() } }] },
    orderBy: { nextSyncAt: "asc" },
    select: { id: true, key: true },
  });
  for (const s of due) {
    if (stopping) return;
    if (await activeJob(s.id)) continue;
    try {
      const { locked } = await withSourceLock(s.key, async () => {
        const job = await createJob(s.id, {}, null);
        return runJob(job.id, jsonLog, ctrl.signal);
      });
      if (!locked) jsonLog("info", "source locked elsewhere, skipped", { source: s.key });
    } catch (e) {
      jsonLog("error", "worker run error", { source: s.key, error: (e as Error).message });
      captureJobFailure("import-source", e, { source: s.key });
    }
  }
}

async function main() {
  jsonLog("info", "worker started", { intervalSeconds: interval / 1000 });
  while (!stopping) {
    try {
      await tick();
    } catch (e) {
      jsonLog("error", "worker tick failed", { error: (e as Error).message });
      captureJobFailure("import-tick", e);
    }
    await maybeSendDigest(db);
    if (stopping) break;
    await new Promise<void>((r) => {
      const t = setTimeout(r, interval);
      wake = () => {
        clearTimeout(t);
        r();
      };
    });
  }
  await db.$disconnect();
  await flushSentry();
  jsonLog("info", "worker stopped");
}

void main();
