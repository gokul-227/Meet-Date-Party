// Runs the refresh job (cleanup + import slice) in-process, like POST /api/jobs/run does on Render.
//   npx tsx scripts/run-refresh-job.ts [--budget-seconds 1200] [--no-cleanup] [--no-imports]
import { db } from "@/lib/db";
import { flush } from "@/lib/slack";
import { runRefresh } from "@/lib/jobs/refresh";

const args = process.argv.slice(2);
const b = args.indexOf("--budget-seconds");
const budgetMs = (b >= 0 ? Number(args[b + 1]) : 1200) * 1000;
runRefresh({ budgetMs, trigger: "cli", cleanup: !args.includes("--no-cleanup"), imports: !args.includes("--no-imports") })
  .then((run) => console.log(JSON.stringify(run ? { msg: "run", id: run.id, status: run.status, eventsDeleted: run.eventsDeleted, units: run.units, created: run.created, updated: run.updated, failed: run.failed, error: run.error } : { msg: "another run is active" })))
  .catch((e) => {
    console.error(JSON.stringify({ msg: "refresh failed", error: (e as Error).message }));
    process.exitCode = 1;
  })
  .finally(async () => {
    await flush();
    await db.$disconnect();
  });
