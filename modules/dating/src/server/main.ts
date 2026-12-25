import { initSentry, captureException, flushSentry } from "./sentry.ts";
initSentry();
import { buildApp } from "./app.ts";
import { pool } from "./db.ts";
import { sweepDueDeletions } from "./purge.ts";
import { applyRetention } from "./retention.ts";
const app = await buildApp();
await app.listen({
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 3079),
});
console.log("Pairly API http://127.0.0.1:" + (process.env.PORT || 3079));
// SEC-009: purge accounts whose 30-day grace period ended (or that the main-app purge marked due). This service
// owns the photo files and the Stripe client. Failed purges stay due and are retried on the next sweep.
const sweep = () => void sweepDueDeletions().then((r) => r.due && console.log("dating purge", JSON.stringify(r))).catch((e) => {
  console.error("dating purge sweep failed", e.message);
  captureException(e, { job: "dating-purge" });
});
setTimeout(sweep, 60_000).unref();
setInterval(sweep, 3_600_000).unref();
// Data retention (docs/DATA_RETENTION.md): old notifications, handled reports, moderation and staff audit records.
const retain = () => void applyRetention().then((r) => Object.values(r).some((n) => n > 0) && console.log("dating retention", JSON.stringify(r))).catch((e) => {
  console.error("dating retention failed", e.message);
  captureException(e, { job: "dating-retention" });
});
setTimeout(retain, 5 * 60_000).unref();
setInterval(retain, 24 * 3_600_000).unref();
for (const sig of ["SIGTERM", "SIGINT"] as const)
  process.on(sig, async () => {
    await app.close();
    await pool.end();
    await flushSentry();
    process.exit(0);
  });
