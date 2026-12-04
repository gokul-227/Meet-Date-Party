// Expired-event cleanup. Listings, city pages and sitemaps already hide events that are over (they filter on
// startsAt/endsAt at query time), so this only keeps the Event table small as imports accumulate.
//
// Deletes IMPORTED events (sourceKey set) that ended more than --days days ago (default 60) and that nobody
// interacted with: no RSVPs, invites, outings or posts. User-created events and anything with history are kept,
// so people's "past events", tickets and check-ins stay intact. Their SourceRecord rows are removed too.
//
//   npx tsx scripts/cleanup-expired-events.ts                    # dry run: prints how many would be deleted
//   npx tsx scripts/cleanup-expired-events.ts --apply            # delete, in batches of 1000
//   npx tsx scripts/cleanup-expired-events.ts --days 30 --apply
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const daysArg = args.indexOf("--days");
const days = Math.max(1, Number(daysArg >= 0 ? args[daysArg + 1] : 60) || 60);
const cutoff = new Date(Date.now() - days * 86400_000);

const where: Prisma.EventWhereInput = {
  sourceKey: { not: null },
  OR: [{ endsAt: { lt: cutoff } }, { endsAt: null, startsAt: { lt: cutoff } }],
  rsvps: { none: {} },
  invites: { none: {} },
  outings: { none: {} },
  posts: { none: {} },
};

async function main() {
  const total = await db.event.count({ where });
  console.log(JSON.stringify({ msg: "expired imported events", endedBefore: cutoff.toISOString(), total, apply }));
  if (!apply || !total) return;
  let deleted = 0;
  for (;;) {
    const batch = await db.event.findMany({ where, select: { id: true }, take: 1000 });
    if (!batch.length) break;
    const ids = batch.map((e) => e.id);
    const [, res] = await db.$transaction([
      db.sourceRecord.deleteMany({ where: { entityType: "EVENT", entityId: { in: ids } } }),
      db.event.deleteMany({ where: { id: { in: ids } } }),
    ]);
    deleted += res.count;
    console.log(JSON.stringify({ msg: "deleted batch", count: res.count, deleted }));
  }
  console.log(JSON.stringify({ msg: "done", deleted }));
}

main()
  .catch((e) => {
    console.error(JSON.stringify({ msg: "cleanup failed", error: (e as Error).message }));
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
