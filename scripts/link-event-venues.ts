// One-off backfill: link Events with venueId = NULL to a Venue using the raw venue fields stored on the event
// (venueName, address, lat, lng; Event has no raw JSON column). Same matcher as the import pipeline
// (src/lib/aggregation/venue-link.ts): name + 150 m, or name + address, same city; otherwise create a Venue when
// name + coordinates are present.
//
// Idempotent: only touches events whose venueId is still NULL, and venues created earlier in the run (or by a
// previous run) are found again by the matcher. Each batch is retried on connection errors.
//
//   npx tsx scripts/link-event-venues.ts                 # dry run (default): counts only, writes nothing
//   npx tsx scripts/link-event-venues.ts --apply         # create venues and set Event.venueId
//   npx tsx scripts/link-event-venues.ts --batch 500
import { db } from "@/lib/db";
import { linkEventVenue, newLinkCtx, type LinkOutcome } from "@/lib/aggregation/venue-link";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const bi = args.indexOf("--batch");
const batchSize = Math.max(50, Math.min(5000, Number(bi >= 0 ? args[bi + 1] : 1000) || 1000));

const counts: Record<string, number> = {};
const bump = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);

async function withRetry<T>(label: string, fn: () => Promise<T>, tries = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= tries) throw err;
      const wait = Math.min(30_000, 1000 * 2 ** i);
      console.warn(`${label}: attempt ${i} failed (${(err as Error).message.split("\n")[0].slice(0, 160)}); retrying in ${wait} ms`);
      await new Promise((r) => setTimeout(r, wait));
      await db.$disconnect().catch(() => {});
    }
  }
}

async function main() {
  const ctx = newLinkCtx({ sourceKey: null, attribution: "", dryRun: !apply });
  const total = await withRetry("count", () => db.event.count({ where: { venueId: null } }));
  console.log(`${apply ? "APPLY" : "DRY RUN"}: ${total} events with venueId = NULL; batch ${batchSize}`);
  let cursor = "";
  let batchNo = 0;
  for (;;) {
    const rows = await withRetry("fetch", () =>
      db.event.findMany({
        where: { venueId: null, id: { gt: cursor } },
        orderBy: { id: "asc" },
        take: batchSize,
        select: { id: true, cityId: true, venueName: true, address: true, lat: true, lng: true, category: true, sourceKey: true, attribution: true },
      }),
    );
    if (!rows.length) break;
    batchNo++;
    const batchCounts = await withRetry(`batch ${batchNo}`, async () => {
      const local: Record<string, number> = {};
      const byVenue = new Map<string, string[]>();
      for (const r of rows) {
        ctx.sourceKey = r.sourceKey;
        ctx.attribution = r.attribution;
        const o: LinkOutcome = await linkEventVenue(ctx, r.cityId, r);
        const k = o.kind === "unlinked" ? `unlinked:${o.reason}` : o.kind === "created" ? "linked:created-venue" : `linked:existing:${o.kind}`;
        local[k] = (local[k] ?? 0) + 1;
        if (o.kind !== "unlinked") byVenue.set(o.venueId, [...(byVenue.get(o.venueId) ?? []), r.id]);
      }
      if (apply)
        for (const [venueId, ids] of byVenue) await db.event.updateMany({ where: { id: { in: ids }, venueId: null }, data: { venueId } });
      return local;
    });
    for (const [k, v] of Object.entries(batchCounts)) bump(k, v);
    cursor = rows[rows.length - 1].id;
    console.log(`batch ${batchNo}: ${rows.length} events (cursor ${cursor})`);
  }
  // Venues created = distinct new venues (one "created" outcome per venue; later events match it by geo/address).
  const created = counts["linked:created-venue"] ?? 0;
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", venuesCreated: created, ...counts }, null, 2));
  if (apply) console.log(`events with venueId now: ${await withRetry("verify", () => db.event.count({ where: { venueId: { not: null } } }))}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
