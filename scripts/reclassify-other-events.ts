// One-time LIVE-010 backfill: re-runs the classifier (with the "Family & kids" category and the fallback rules) over
// upcoming events whose category is still "other". Only rows in "other" can change, and only their category.
// Idempotent: a second run finds nothing new to move.
//   npx tsx scripts/reclassify-other-events.ts --dry-run   # report only
//   npx tsx scripts/reclassify-other-events.ts             # apply
import { db } from "@/lib/db";
import { classifyEvent } from "@/lib/aggregation/classify";

const dryRun = process.argv.includes("--dry-run");
const BATCH = 500;

async function counts() {
  const rows = await db.event.groupBy({ by: ["category"], where: { startsAt: { gt: new Date() } }, _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.category, r._count._all]).sort((a, b) => Number(b[1]) - Number(a[1])));
}

async function main() {
  const before = await counts();
  console.log(`${dryRun ? "[dry run] " : ""}before:`, before);
  const moved: Record<string, number> = {};
  // Keyset paging on id (rows leave the "other" filter as they are updated, so Prisma cursors would skip some).
  const now = new Date();
  let cursor: string | undefined, scanned = 0;
  for (;;) {
    const rows = await db.event.findMany({
      where: { category: "other", startsAt: { gt: now }, ...(cursor ? { id: { gt: cursor } } : {}) },
      select: { id: true, title: true, tags: true, description: true },
      orderBy: { id: "asc" },
      take: BATCH,
    });
    if (!rows.length) break;
    cursor = rows[rows.length - 1].id;
    scanned += rows.length;
    const byCat = new Map<string, string[]>();
    for (const r of rows) {
      const { category } = classifyEvent({ title: r.title, categories: r.tags, description: r.description ?? "" });
      // Never touch the 18+ gate from a backfill; adult hits stay for moderators.
      if (category === "other" || category === "adult") continue;
      byCat.set(category, [...(byCat.get(category) ?? []), r.id]);
    }
    for (const [category, ids] of byCat) {
      moved[category] = (moved[category] ?? 0) + ids.length;
      // The category guard keeps this safe against concurrent imports and re-runs.
      if (!dryRun) await db.event.updateMany({ where: { id: { in: ids }, category: "other" }, data: { category } });
    }
  }
  console.log(`scanned ${scanned} upcoming "other" events; ${dryRun ? "would move" : "moved"}:`, moved);
  if (!dryRun) console.log("after:", await counts());
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
