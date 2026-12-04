// Past-event cleanup (also step 1 of the 2-hourly refresh job, src/lib/jobs/refresh.ts).
// Deletes EVERY event whose end (or start, if no end) is before the start of today in its city's timezone
// (Europe/Berlin fallback), imported or user-created. RSVPs/tickets/check-ins and invites cascade; posts and
// outings stay with the event link nulled; saved items, source records and event chat contexts are cleared.
//
//   npx tsx scripts/cleanup-expired-events.ts           # dry run: counts only
//   npx tsx scripts/cleanup-expired-events.ts --apply   # delete in batches of 500
import { db } from "@/lib/db";
import { cleanupPastEvents } from "@/lib/jobs/refresh";

const apply = process.argv.includes("--apply");
cleanupPastEvents({ dryRun: !apply })
  .then((r) => console.log(JSON.stringify({ msg: apply ? "deleted past events" : "dry run: past events", ...r })))
  .catch((e) => {
    console.error(JSON.stringify({ msg: "cleanup failed", error: (e as Error).message }));
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
