// Import pipeline: fetch → normalize → validate (zod) → dedupe/persist → metrics. One ImportJob per run.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptSecret } from "./crypto";
import { persist, VANISHED, type PersistCtx } from "./persist";
import { getConnector } from "./registry";
import { normalizedSchema, SourceDisabledError, type ConnectorContext, type Logger } from "./types";
import { mergeExactDuplicates } from "./merge";
import { importFailed } from "@/lib/slack-ops";
import { setting } from "@/lib/platform-settings";
import { ACTIVE_STATUSES } from "@/lib/discovery/events-rules";
import { notify, notifyAdmins } from "@/lib/discovery/events-data";
import { importYield } from "@/lib/request-load";

const MAX_ERRORS = 500;
/** Most events one calendar connected by a member may list. */
export const MEMBER_FEED_MAX = 500;
export const STALE_JOB_MS = 6 * 60 * 60 * 1000;
/** A QUEUED/RUNNING job whose row has not been touched for this long belongs to a dead process (deploy, sleep, OOM):
 * running jobs write a heartbeat every minute. */
export const ORPHAN_JOB_MS = 15 * 60_000;
/** Progress is written every FLUSH_EVERY records (not per page) to keep DB writes low on the shared pool. */
const FLUSH_EVERY = 100;

// One import at a time per process, whoever starts it (refresh job, admin "Run now", Slack). Render free has one
// slow CPU and a 512 MB cap; overlapping imports were the main cause of slow pages during refreshes.
const gq = globalThis as unknown as { __mdpImportQueue?: Promise<unknown> };
export function serialImport<T>(fn: () => Promise<T>): Promise<T> {
  const prev = gq.__mdpImportQueue ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  gq.__mdpImportQueue = next.catch(() => {});
  return next;
}

/** Marks QUEUED/RUNNING jobs without a recent heartbeat as FAILED. Returns how many were reaped. */
export async function reapOrphanJobs(now = Date.now()) {
  const r = await db.importJob.updateMany({
    where: { status: { in: ["QUEUED", "RUNNING"] }, updatedAt: { lt: new Date(now - ORPHAN_JOB_MS) } },
    data: { status: "FAILED", error: "Import stopped without finishing (process restarted or slept).", finishedAt: new Date(now) },
  });
  return r.count;
}

/** Live imports only (recent heartbeat); orphaned rows from dead processes are not counted. */
export function countActiveJobs(now = Date.now()) {
  return db.importJob.count({ where: { status: { in: ["QUEUED", "RUNNING"] }, updatedAt: { gte: new Date(now - ORPHAN_JOB_MS) } } });
}

export const jsonLog: Logger = (level, msg, extra) => {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...extra });
  if (level === "error") console.error(line);
  else console.log(line);
};

/** Runs fn while holding a Postgres advisory lock for the source key (transaction-scoped, one connection). */
export async function withSourceLock<T>(key: string, fn: () => Promise<T>): Promise<{ locked: boolean; result?: T }> {
  return db.$transaction(
    async (tx) => {
      const [row] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${key})) AS locked`;
      if (!row?.locked) return { locked: false };
      return { locked: true, result: await fn() };
    },
    { timeout: STALE_JOB_MS, maxWait: 10_000 },
  );
}

/** A job is active if QUEUED/RUNNING with a heartbeat inside ORPHAN_JOB_MS. */
export async function activeJob(sourceId: string) {
  return db.importJob.findFirst({
    where: { sourceId, status: { in: ["QUEUED", "RUNNING"] }, updatedAt: { gt: new Date(Date.now() - ORPHAN_JOB_MS) } },
    select: { id: true, status: true },
  });
}

export async function createJob(sourceId: string, params: Record<string, unknown> = {}, triggeredById?: string | null) {
  return db.importJob.create({ data: { sourceId, params: params as Prisma.InputJsonValue, triggeredById: triggeredById ?? null } });
}

export type JobSummary = { jobId: string; status: string; fetched: number; created: number; updated: number; unchanged: number; duplicates: number; failed: number; error: string };

export function runJob(jobId: string, log: Logger = jsonLog, signal?: AbortSignal): Promise<JobSummary> {
  return serialImport(() => runJobNow(jobId, log, signal));
}

async function runJobNow(jobId: string, log: Logger, signal?: AbortSignal): Promise<JobSummary> {
  const job = await db.importJob.findUniqueOrThrow({ where: { id: jobId }, include: { source: { include: { owner: { select: { id: true, suspended: true } } } } } });
  const src = job.source;
  let pending = 0;
  let truncated = false;
  const m = { fetched: 0, created: 0, updated: 0, unchanged: 0, duplicates: 0, failed: 0 };
  let errorsStored = 0;
  const addError = async (externalId: string, message: string) => {
    m.failed++;
    if (errorsStored++ < MAX_ERRORS) await db.importError.create({ data: { jobId, externalId: externalId.slice(0, 200), message: message.slice(0, 1000) } });
  };
  const flush = () => db.importJob.update({ where: { id: jobId }, data: m });
  await db.importJob.update({ where: { id: jobId }, data: { status: "RUNNING", startedAt: new Date() } });
  // Heartbeat (updatedAt) so a slow page fetch is never mistaken for an orphan.
  const heartbeat = setInterval(() => void flush().catch(() => {}), 60_000);
  heartbeat.unref?.();
  let flushedAt = 0;
  const started = Date.now();
  log("info", "import started", { jobId, source: src.key, connector: src.connector });
  let status = "SUCCEEDED";
  let error = "";
  try {
    const connector = getConnector(src.connector);
    if (!connector) throw new SourceDisabledError(`Unknown connector "${src.connector}".`);
    if (!src.license.trim()) throw new SourceDisabledError("Source has no licence recorded; set it before importing.");
    if (src.owner?.suspended) throw new SourceDisabledError("The account behind this calendar is suspended.");
    const merged = { ...connector.defaultConfig, ...(src.config as Record<string, unknown>), ...(job.params as Record<string, unknown>) };
    const parsed = connector.configSchema.safeParse(merged);
    if (!parsed.success) throw new SourceDisabledError(`Invalid config: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    const config = parsed.data as Record<string, unknown>;
    let apiKey: string | undefined;
    if (connector.needsApiKey) {
      if (!src.apiKeyCiphertext) throw new SourceDisabledError("API key not configured for this source.");
      apiKey = decryptSecret(src.apiKeyCiphertext);
    }
    let city: ConnectorContext["city"] = null;
    const citySlug = connector.cityConfigKey ? (config[connector.cityConfigKey] as string | undefined) : undefined;
    if (citySlug) {
      city = await db.city.findUnique({ where: { slug: citySlug }, select: { id: true, slug: true, name: true, lat: true, lng: true, timezone: true, countryCode: true } });
      if (!city) throw new SourceDisabledError(`City "${citySlug}" not found; run geonames-cities first.`);
    }
    const ctx: ConnectorContext = { sourceKey: src.key, config, apiKey, log, signal, city };
    const pctx: PersistCtx = {
      sourceId: src.id,
      sourceKey: src.key,
      attribution: src.attribution || String(config.attribution ?? "") || connector.attribution,
      cityCache: new Map(),
      defaultCity: city,
      owner: src.ownerId ? { id: src.ownerId, organizerId: src.organizerId, reviewAll: await setting("events.requireReview", false), pending: 0 } : undefined,
    };
    if (connector.beforeRun) await connector.beforeRun(ctx);
    for await (const page of connector.fetch(ctx)) {
      if (truncated) break;
      for (const raw of page) {
        if (src.ownerId && m.created + m.updated + m.unchanged + m.failed >= MEMBER_FEED_MAX) {
          truncated = true;
          break;
        }
        // Give pending web requests the CPU first: one record at a time, then back off while pages are rendering.
        await importYield();
        m.fetched++;
        let externalId = "";
        try {
          const rec = connector.normalize(raw, ctx);
          if (!rec) continue; // skipped (not importable: no name, cancelled, out of range); = fetched - other counters
          externalId = rec.externalId;
          const valid = normalizedSchema.safeParse(rec);
          if (!valid.success) {
            await addError(externalId, `Validation: ${valid.error.issues.slice(0, 3).map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
            continue;
          }
          const r = await persist(pctx, valid.data);
          m[r.change]++;
          m.duplicates += r.duplicates;
        } catch (e) {
          await addError(externalId, (e as Error).message);
        }
      }
      if (m.fetched - flushedAt >= FLUSH_EVERY) {
        flushedAt = m.fetched;
        await flush();
        log("info", "import progress", { jobId, source: src.key, ...m });
      }
    }
    if (connector.afterRun) {
      const extra = await connector.afterRun(ctx);
      if (extra) log("info", "import post-processing", { jobId, source: src.key, ...extra });
      const missing = (extra as { featuredMissing?: string[] } | undefined)?.featuredMissing ?? [];
      for (const name of missing) await addError(`featured:${name}`, `Featured city not found in data: ${name}`);
    }
    pending = pctx.owner?.pending ?? 0;
    if (src.ownerId && m.fetched > 0 && m.failed === 0 && !truncated) await cancelVanished(src.id, started);
    if (!src.ownerId && m.created + m.updated > 0) {
      const merged = await mergeExactDuplicates(src.key);
      if (merged) log("info", "import duplicates merged", { jobId, source: src.key, merged });
    }
    if (m.failed > 0) status = m.created + m.updated + m.unchanged > 0 ? "PARTIAL" : "FAILED";
  } catch (e) {
    status = "FAILED";
    error = (e as Error).message.slice(0, 1000);
    log("error", "import failed", { jobId, source: src.key, error });
  }
  clearInterval(heartbeat);
  const now = new Date();
  await db.importJob.update({ where: { id: jobId }, data: { ...m, status, error, finishedAt: now } });
  await db.dataSource.update({
    where: { id: src.id },
    data: { lastSyncAt: now, lastStatus: status, nextSyncAt: new Date(now.getTime() + src.syncIntervalMinutes * 60_000) },
  });
  log("info", "import finished", { jobId, source: src.key, status, ms: Date.now() - started, ...m });
  // #job-imports, grouped once per source per hour, with Run now / Pause / Acknowledge.
  if (src.ownerId) {
    if (pending) await notifyAdmins("event.review", `${pending} events from a connected calendar await review`, "/admin/moderation");
    if (status === "FAILED" && src.lastStatus !== "FAILED") await notify([src.ownerId], "event.feed_failed", `We could not update your calendar "${src.name}". ${error || "Check the link."}`, "/events/import");
  } else if (status === "FAILED" && !/monthly cap reached/i.test(error)) await importFailed(src.key, error || `${m.failed} records failed`, jobId);
  return { jobId, status, error, ...m };
}

/** Upcoming events the organiser took out of their calendar are cancelled here too, and their guests are told. */
async function cancelVanished(sourceId: string, startedAt: number) {
  const gone = await db.sourceRecord.findMany({ where: { sourceId, entityType: "EVENT", contentHash: { not: VANISHED }, lastSeenAt: { lt: new Date(startedAt) } }, select: { entityId: true } });
  if (!gone.length) return;
  const events = await db.event.findMany({
    where: { id: { in: gone.map((g) => g.entityId) }, startsAt: { gt: new Date() }, status: { in: ["PUBLISHED", "PENDING_REVIEW"] } },
    select: { id: true, slug: true, title: true, rsvps: { where: { status: { in: ACTIVE_STATUSES } }, select: { userId: true } } },
  });
  await db.event.updateMany({ where: { id: { in: events.map((e) => e.id) } }, data: { status: "CANCELED" } });
  // Marked, so an event that comes back in the calendar is published again (see persistEvent).
  await db.sourceRecord.updateMany({ where: { sourceId, entityId: { in: events.map((e) => e.id) } }, data: { contentHash: VANISHED } });
  for (const e of events) await notify(e.rsvps.map((r) => r.userId), "event.canceled", `${e.title} has been canceled.`, `/events/${e.slug}`);
}

/** Creates and runs a job under the source's advisory lock. Returns null if another run holds the lock. */
export async function runSourceNow(sourceKey: string, params: Record<string, unknown> = {}, triggeredById?: string | null, log: Logger = jsonLog) {
  const src = await db.dataSource.findUniqueOrThrow({ where: { key: sourceKey } });
  const job = await createJob(src.id, params, triggeredById);
  const { locked, result } = await withSourceLock(src.key, () => runJob(job.id, log));
  if (!locked) {
    await db.importJob.update({ where: { id: job.id }, data: { status: "FAILED", error: "Another import of this source is running.", finishedAt: new Date() } });
    return null;
  }
  return result!;
}
