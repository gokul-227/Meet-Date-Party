// mdp-worker (VM deploy): pops refresh run ids from Redis (queued by POST /api/jobs/run) and runs them here, so
// the web container only serves requests. executeRun covers cleanup, imports, IndexNow and the scheduled digests.
// It also ticks maybeSendDigest hourly. SIGTERM stops after the current run. JSON logs.
import { db } from "@/lib/db";
import { executeRun } from "@/lib/jobs/refresh";
import { popRefresh } from "@/lib/jobs/queue";
import { jsonLog } from "@/lib/aggregation/pipeline";
import { maybeSendDigest } from "@/lib/slack-digest";

let stopping = false;
for (const s of ["SIGTERM", "SIGINT"] as const)
  process.on(s, () => {
    stopping = true;
    jsonLog("info", "job worker stopping", { signal: s });
  });

async function main() {
  jsonLog("info", "job worker started", {});
  let lastDigest = 0;
  while (!stopping) {
    try {
      const runId = await popRefresh(20);
      if (runId) {
        const run = await db.jobRun.findUnique({ where: { id: runId }, select: { status: true } });
        if (run?.status === "RUNNING") {
          jsonLog("info", "job worker run", { runId });
          await executeRun(runId, { trigger: "queue" });
        } else jsonLog("warn", "job worker skipped run", { runId, status: run?.status ?? "missing" });
      }
      if (Date.now() - lastDigest > 3_600_000) {
        lastDigest = Date.now();
        await maybeSendDigest(db).catch((e) => jsonLog("error", "digest failed", { error: (e as Error).message }));
      }
    } catch (e) {
      jsonLog("error", "job worker loop error", { error: (e as Error).message });
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
  await db.$disconnect();
  process.exit(0);
}

void main();
