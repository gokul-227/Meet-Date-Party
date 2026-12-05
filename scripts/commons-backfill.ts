// One-off / manual Commons backfill (the worker also runs it every 6 h in small batches).
//   npx tsx scripts/commons-backfill.ts [--limit 6000] [--cities 3000]
import { backfillCommons } from "../src/lib/media/commons";
import { db } from "../src/lib/db";

const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? Number(process.argv[i + 1]) : undefined; };
(async () => {
  console.log(await backfillCommons({ limit: arg("--limit") ?? 6000, citiesLimit: arg("--cities") ?? 3000 }));
  await db.$disconnect();
})();
