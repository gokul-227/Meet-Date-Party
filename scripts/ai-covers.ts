// Fills the AI cover library (see src/lib/media/ai-cover-gen.ts). Usage:
//   npx tsx scripts/ai-covers.ts [--budget 170] [--plan]
// Needs DATABASE_URL, S3_* and CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_AI_API_TOKEN. The job worker runs the same fill
// once a day (AI_COVERS_DAILY_BUDGET) until every slot exists.
import { fillAiCovers, plannedJobs } from "../src/lib/media/ai-cover-gen";
import { db } from "../src/lib/db";

const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
(async () => {
  if (process.argv.includes("--plan")) {
    const jobs = await plannedJobs();
    console.log(`${jobs.length} slots missing; first: ${jobs.slice(0, 3).map((j) => j.key).join(", ")}`);
  } else {
    await fillAiCovers({ budget: Number(arg("--budget") ?? 170) });
  }
  await db.$disconnect();
})();
