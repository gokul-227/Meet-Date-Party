// mdp-worker (VM deploy): pops refresh run ids from Redis (queued by POST /api/jobs/run) and runs them here, so
// the web container only serves requests. executeRun covers cleanup, imports, IndexNow and the scheduled digests.
// It also ticks maybeSendDigest hourly, fills the AI cover library once a day (AI_COVERS_DAILY_BUDGET, default 80,
// inside the Workers AI free allowance) and backfills Commons images for venues/cities in small throttled batches, and reads "From around the web" feeds. SIGTERM stops after the current run. JSON logs.
import { checkPhotos } from "./photo/worker";
import { db } from "@/lib/db";
import { executeRun } from "@/lib/jobs/refresh";
import { popRefresh } from "@/lib/jobs/queue";
import { jsonLog } from "@/lib/aggregation/pipeline";
import { maybeSendDigest } from "@/lib/slack-digest";
import { fillAiCovers } from "@/lib/media/ai-cover-gen";
import { backfillCommons } from "@/lib/media/commons";
import { purgeDueAccounts } from "@/lib/account/deletion";
import { runWebPosts } from "@/lib/web-posts/import";
import { captureJobFailure, flushSentry, initWorkerSentry, runMonitored } from "@/lib/sentry-node";

initWorkerSentry("job-worker");
// Sentry Crons: the Cloudflare Worker queues a refresh (cleanup + import slice) every 2 hours; the purge runs hourly.
const REFRESH_MONITOR = { schedule: { type: "crontab" as const, value: "0 */2 * * *" }, checkinMargin: 30, maxRuntime: 60, timezone: "Etc/UTC" };
const PURGE_MONITOR = { schedule: { type: "interval" as const, value: 1, unit: "hour" as const }, checkinMargin: 30, maxRuntime: 30 };

let stopping = false;
for (const s of ["SIGTERM", "SIGINT"] as const)
  process.on(s, () => {
    stopping = true;
    jsonLog("info", "job worker stopping", { signal: s });
  });

async function main() {
  jsonLog("info", "job worker started", {});
  let lastDigest = 0;
  let lastCovers = 0;
  let lastCommons = 0;
  let lastPurge = 0;
  let lastWebPosts = 0;
  while (!stopping) {
    try {
      await checkPhotos().catch(() => jsonLog("error", "Photo checks paused", {}));
      const runId = await popRefresh(20);
      if (runId) {
        const run = await db.jobRun.findUnique({ where: { id: runId }, select: { status: true } });
        if (run?.status === "RUNNING") {
          jsonLog("info", "job worker run", { runId });
          await runMonitored(
            "refresh-run",
            async () => {
              const done = await executeRun(runId, { trigger: "queue" });
              if (done?.status === "FAILED") throw new Error(`refresh run ${runId} failed: ${(done.error || "").slice(0, 300)}`);
              if (done?.status === "PARTIAL") captureJobFailure("refresh-run", new Error(`refresh run ${runId} partial: ${(done.error || "").slice(0, 300)}`));
              return done;
            },
            REFRESH_MONITOR,
          ).catch((e) => jsonLog("error", "job worker run failed", { runId, error: (e as Error).message }));
        } else jsonLog("warn", "job worker skipped run", { runId, status: run?.status ?? "missing" });
      }
      if (Date.now() - lastPurge > 3_600_000) {
        // Account deletion: hourly purge of accounts past their 30-day grace period (also runs with each refresh).
        lastPurge = Date.now();
        await runMonitored("account-purge", () => purgeDueAccounts(), PURGE_MONITOR)
          .then((r) => r.due && jsonLog("info", "account purge", r))
          .catch((e) => jsonLog("error", "account purge failed", { error: (e as Error).message }));
      }
      if (Date.now() - lastDigest > 3_600_000) {
        lastDigest = Date.now();
        await maybeSendDigest(db).catch((e) => {
          jsonLog("error", "digest failed", { error: (e as Error).message });
          captureJobFailure("digest", e);
        });
      }
      // Media jobs run only while no refresh is queued, so imports keep priority.
      if (!runId && process.env.CLOUDFLARE_AI_API_TOKEN && Date.now() - lastCovers > 24 * 3_600_000) {
        lastCovers = Date.now();
        const budget = Number(process.env.AI_COVERS_DAILY_BUDGET ?? 80);
        await fillAiCovers({ budget, pauseMs: 3000, log: (m) => jsonLog("info", m, {}) }).catch((e) => {
          jsonLog("error", "ai covers failed", { error: (e as Error).message });
          captureJobFailure("ai-covers", e);
        });
      }
      if (!runId && Date.now() - lastCommons > 6 * 3_600_000) {
        lastCommons = Date.now();
        await backfillCommons({ limit: 400, log: (m) => jsonLog("info", m, {}) }).catch((e) => {
          jsonLog("error", "commons backfill failed", { error: (e as Error).message });
          captureJobFailure("commons-backfill", e);
        });
      }
      // "From around the web" (docs/ops/WEB_POSTS.md): every 15 minutes, at most FEEDS_PER_RUN due feeds, one at a
      // time under a lock, only while no refresh is queued. WEB_POSTS=off stops it.
      if (!runId && Date.now() - lastWebPosts > 15 * 60_000) {
        lastWebPosts = Date.now();
        await runWebPosts({ log: (m, data) => jsonLog("info", m, data ?? {}) }).catch((e) => {
          jsonLog("error", "web posts failed", { error: (e as Error).message });
          captureJobFailure("web-posts", e);
        });
      }
    } catch (e) {
      jsonLog("error", "job worker loop error", { error: (e as Error).message });
      captureJobFailure("job-worker-loop", e);
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
  await db.$disconnect();
  await flushSentry();
  process.exit(0);
}

void main();
