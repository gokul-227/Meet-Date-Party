// Recurring refresh job (every 2 hours, POST /api/jobs/run from a Cloudflare Worker cron):
//   1. cleanup: delete every event that is over (end, or start when there is no end, before the start of today
//      in the event city's timezone, Europe/Berlin as fallback), user-created and imported alike;
//   2. imports: a time-boxed slice of import "units" (source × city × query) through the existing pipeline,
//      rotating through all units with a cursor persisted in PlatformSetting so successive runs cover everything.
//
// Limits: one run at a time (advisory lock + RUNNING row with heartbeat), sequential units (Render free: 512 MB,
// ~0.1 CPU), ~20 min budget, each source's own syncIntervalMinutes between runs of the same unit, and SerpApi only
// once per calendar month per (city, query) with 1 search each (75/month, inside the connector's monthly cap).
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { createJob, jsonLog, reapOrphanJobs, runJob, withSourceLock } from "@/lib/aggregation/pipeline";
import { mergeSwitchedOffSources } from "@/lib/aggregation/merge";
import { importYield } from "@/lib/request-load";
import { getConnector } from "@/lib/aggregation/registry";
import { cityUrl, eventUrl, submitIndexNow, venueUrl } from "@/lib/indexnow";
import { upcomingPublicEventWhere } from "@/lib/sitemap";
import { refreshFailed, runScheduledReports } from "@/lib/slack-ops";

export const JOB_KIND = "refresh";
const LOCK_KEY = "mdp-job:refresh";
const CURSOR_KEY = "jobs.refresh.cursor";
/** A RUNNING row without a heartbeat for this long belongs to a process that died (deploy, OOM). */
const STALE_MS = 10 * 60_000;
export const DEFAULT_BUDGET_MS = 20 * 60_000;

export const SERPAPI_KEY = "serpapi-google-events";
export const SERPAPI_EU_CITIES = [
  "berlin-de", "london-gb", "paris-fr", "amsterdam-nl", "madrid-es", "lisbon-pt", "prague-cz", "vienna-at",
  "copenhagen-dk", "stockholm-se", "munich-de", "hamburg-de", "rome-it", "dublin-ie", "warsaw-pl",
];
/** undefined = the connector default ("events in <City>"). */
export const SERPAPI_TOPICS: (string | undefined)[] = [undefined, "concerts", "nightlife", "comedy", "sports events"];

// ── 1. Cleanup ──

/** Ids of events that are over: COALESCE(end, start) before local midnight today in the city's timezone. */
async function pastEventIds(limit: number) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    WITH tz AS (SELECT name FROM pg_timezone_names)
    SELECT e.id FROM "Event" e
    JOIN "City" c ON c.id = e."cityId"
    LEFT JOIN tz ON tz.name = c.timezone
    WHERE COALESCE(e."endsAt", e."startsAt") <
      (date_trunc('day', now() AT TIME ZONE COALESCE(tz.name, 'Europe/Berlin')) AT TIME ZONE COALESCE(tz.name, 'Europe/Berlin'))
    LIMIT ${limit}`;
  return rows.map((r) => r.id);
}

export type CleanupResult = { events: number; rsvps: number; invites: number; outingsUnlinked: number; postsUnlinked: number; savedItems: number; sourceRecords: number };

/**
 * Deletes past events in batches. RSVPs (tickets, check-ins), invites and artist links cascade; posts and outings
 * keep existing with eventId nulled (FK ON DELETE SET NULL); saved items, source records, duplicate candidates and
 * event chat contexts (polymorphic, no FK) are removed/unlinked here. dryRun only counts.
 */
export async function cleanupPastEvents(opts: { dryRun?: boolean; batch?: number; log?: typeof jsonLog } = {}): Promise<CleanupResult> {
  const batch = opts.batch ?? 200;
  const out: CleanupResult = { events: 0, rsvps: 0, invites: 0, outingsUnlinked: 0, postsUnlinked: 0, savedItems: 0, sourceRecords: 0 };
  if (opts.dryRun) {
    const ids = await pastEventIds(1_000_000);
    const where = { eventId: { in: ids } };
    out.events = ids.length;
    out.rsvps = await db.eventRsvp.count({ where });
    out.invites = await db.eventInvite.count({ where });
    out.outingsUnlinked = await db.outing.count({ where });
    out.postsUnlinked = await db.post.count({ where });
    out.savedItems = await db.savedItem.count({ where: { targetType: "EVENT", targetId: { in: ids } } });
    out.sourceRecords = await db.sourceRecord.count({ where: { entityType: "EVENT", entityId: { in: ids } } });
    return out;
  }
  for (;;) {
    await importYield();
    const ids = await pastEventIds(batch);
    if (!ids.length) break;
    const where = { eventId: { in: ids } };
    // Remember public URLs so /events/<slug> can 301 to the city page after the row is gone (SEO).
    const gone = await db.event.findMany({ where: { id: { in: ids }, visibility: "PUBLIC", isAdult: false }, select: { slug: true, city: { select: { slug: true } } } });
    const [rsvps, invites, outings, posts, saved, records] = await db.$transaction([
      db.eventRsvp.count({ where }),
      db.eventInvite.count({ where }),
      db.outing.count({ where }),
      db.post.count({ where }),
      db.savedItem.deleteMany({ where: { targetType: "EVENT", targetId: { in: ids } } }),
      db.sourceRecord.deleteMany({ where: { entityType: "EVENT", entityId: { in: ids } } }),
      db.duplicateCandidate.deleteMany({ where: { entityType: "EVENT", OR: [{ primaryId: { in: ids } }, { duplicateId: { in: ids } }] } }),
      db.conversation.updateMany({ where: { contextType: "EVENT", contextId: { in: ids } }, data: { contextType: null, contextId: null } }),
      db.event.deleteMany({ where: { id: { in: ids } } }),
      db.eventTombstone.createMany({ data: gone.map((g) => ({ slug: g.slug, citySlug: g.city.slug })), skipDuplicates: true }),
    ]);
    out.events += ids.length;
    out.rsvps += rsvps;
    out.invites += invites;
    out.outingsUnlinked += outings;
    out.postsUnlinked += posts;
    out.savedItems += saved.count;
    out.sourceRecords += records.count;
    if (ids.length < batch) break;
  }
  await db.eventTombstone.deleteMany({ where: { deletedAt: { lt: new Date(Date.now() - 180 * 86_400_000) } } }).catch(() => undefined);
  (opts.log ?? jsonLog)("info", "past events cleanup", out);
  return out;
}

// ── 2. Import units ──

export type Unit = { key: string; sourceKey: string; params: Record<string, unknown>; minIntervalMs: number | "month" };

const unitKey = (sourceKey: string, citySlug?: string, query?: string) => [sourceKey, citySlug ?? "", query ?? ""].join("|");

/** All import units for enabled event sources, in a stable order. */
export async function buildUnits(): Promise<Unit[]> {
  const sources = await db.dataSource.findMany({ where: { enabled: true, entity: { not: "GEO" } }, orderBy: { key: "asc" } });
  const units: Unit[] = [];
  for (const s of sources) {
    const c = getConnector(s.connector);
    if (!c) continue;
    const interval = s.syncIntervalMinutes * 60_000;
    if (s.key === SERPAPI_KEY) {
      for (const city of SERPAPI_EU_CITIES)
        for (const topic of SERPAPI_TOPICS) {
          const cityName = await cityLabel(city);
          const query = topic ? `${topic} in ${cityName}` : undefined;
          units.push({ key: unitKey(s.key, city, query), sourceKey: s.key, params: { citySlug: city, maxSearches: 1, ...(query ? { query } : {}) }, minIntervalMs: "month" });
        }
      continue;
    }
    if (c.cityConfigKey) {
      // Per-city connector: every city this source has been run for, plus its configured default.
      const jobs = await db.importJob.findMany({ where: { sourceId: s.id }, select: { params: true } });
      const cities = new Set<string>();
      const cfgCity = (s.config as Record<string, unknown>)[c.cityConfigKey];
      if (typeof cfgCity === "string" && cfgCity) cities.add(cfgCity);
      for (const j of jobs) {
        const v = (j.params as Record<string, unknown>)[c.cityConfigKey];
        if (typeof v === "string" && v) cities.add(v);
      }
      for (const city of [...cities].sort())
        units.push({ key: unitKey(s.key, city), sourceKey: s.key, params: { [c.cityConfigKey]: city }, minIntervalMs: interval });
      continue;
    }
    units.push({ key: unitKey(s.key), sourceKey: s.key, params: {}, minIntervalMs: interval });
  }
  return units;
}

const cityNames = new Map<string, string>();
async function cityLabel(slug: string) {
  if (!cityNames.has(slug)) {
    const c = await db.city.findUnique({ where: { slug }, select: { name: true } });
    cityNames.set(slug, c?.name ?? slug);
  }
  return cityNames.get(slug)!;
}

/** Last attempt per unit key (from ImportJob history), so every source's own interval is respected. */
async function lastRuns(units: Unit[]) {
  const keys = [...new Set(units.map((u) => u.sourceKey))];
  const since = new Date(Date.now() - 40 * 86400_000);
  const jobs = await db.importJob.findMany({
    where: { source: { key: { in: keys } }, createdAt: { gt: since }, NOT: { error: "Another import of this source is running." } },
    select: { params: true, createdAt: true, source: { select: { key: true, connector: true } } },
  });
  const last = new Map<string, Date>();
  for (const j of jobs) {
    const p = j.params as Record<string, unknown>;
    const ck = getConnector(j.source.connector)?.cityConfigKey;
    const k = unitKey(j.source.key, ck ? (p[ck] as string | undefined) : undefined, p.query as string | undefined);
    const prev = last.get(k);
    if (!prev || prev < j.createdAt) last.set(k, j.createdAt);
  }
  return last;
}

export function isDue(u: Unit, last: Date | undefined, now = new Date()) {
  if (!last) return true;
  if (u.minIntervalMs === "month") return last.toISOString().slice(0, 7) !== now.toISOString().slice(0, 7);
  return now.getTime() - last.getTime() >= u.minIntervalMs;
}

// ── Run orchestration ──

export type RunOptions = { budgetMs?: number; trigger?: string; cleanup?: boolean; imports?: boolean; log?: typeof jsonLog };

/** Claims the single run slot. Returns null when another run is active. */
export async function startRun(trigger: string) {
  // ImportJob rows left QUEUED/RUNNING by a process that died (deploy, sleep) would otherwise count as running forever.
  await reapOrphanJobs().catch(() => 0);
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${LOCK_KEY})) AS locked`;
    if (!row?.locked) return null;
    const staleBefore = new Date(Date.now() - STALE_MS);
    await tx.jobRun.updateMany({
      where: { kind: JOB_KIND, status: "RUNNING", heartbeatAt: { lt: staleBefore } },
      data: { status: "FAILED", error: "Run stopped without finishing (process restarted).", finishedAt: new Date() },
    });
    if (await tx.jobRun.findFirst({ where: { kind: JOB_KIND, status: "RUNNING" }, select: { id: true } })) return null;
    return tx.jobRun.create({ data: { kind: JOB_KIND, trigger } });
  });
}

type UnitResult = { unit: string; status: string; fetched: number; created: number; updated: number; failed: number; error?: string };

export async function executeRun(runId: string, opts: RunOptions = {}) {
  const log = opts.log ?? jsonLog;
  const budgetMs = opts.budgetMs ?? DEFAULT_BUDGET_MS;
  const started = Date.now();
  const deadline = started + budgetMs;
  const errors: string[] = [];
  const results: UnitResult[] = [];
  let cleanup: CleanupResult | null = null;
  const beat = (data: Prisma.JobRunUpdateInput = {}) => db.jobRun.update({ where: { id: runId }, data: { ...data, heartbeatAt: new Date() } });
  // Heartbeat while a long unit runs, so a live run is never taken for a dead one.
  const timer = setInterval(() => void beat().catch(() => {}), 60_000);
  timer.unref?.();
  try {
    if (opts.cleanup !== false) {
      try {
        cleanup = await cleanupPastEvents({ log });
        await beat({ eventsDeleted: cleanup.events });
      } catch (e) {
        errors.push(`cleanup: ${(e as Error).message.slice(0, 300)}`);
      }
      // Every import merges its own duplicates; a source that is switched off no longer imports, so do it here.
      try {
        const merged = await mergeSwitchedOffSources();
        if (merged) log("info", "duplicates of switched-off sources merged", { merged });
      } catch (e) {
        errors.push(`duplicates: ${(e as Error).message.slice(0, 300)}`);
      }
      // Account deletion (SEC-003/SEC-017): purge accounts whose 30-day grace period has ended.
      try {
        const { purgeDueAccounts } = await import("@/lib/account/deletion");
        const purge = await purgeDueAccounts();
        if (purge.due) log("info", "account purge", purge);
      } catch (e) {
        errors.push(`account purge: ${(e as Error).message.slice(0, 300)}`);
      }
      // Data retention (docs/DATA_RETENTION.md): old reports, audit and sign-in logs, notifications.
      try {
        const { applyRetention } = await import("@/lib/retention");
        const kept = await applyRetention();
        if (Object.values(kept).some((n) => n > 0)) log("info", "data retention", kept);
      } catch (e) {
        errors.push(`retention: ${(e as Error).message.slice(0, 300)}`);
      }
    }
    let remaining = 0;
    if (opts.imports !== false) {
      const units = await buildUnits();
      const last = await lastRuns(units);
      const due = units.filter((u) => isDue(u, last.get(u.key)));
      const cur = await db.platformSetting.findUnique({ where: { key: CURSOR_KEY } });
      const cursorKey = (cur?.value as { after?: string } | null)?.after ?? "";
      // Rotate: start after the last unit processed by the previous run.
      const startIdx = Math.max(0, due.findIndex((u) => u.key > cursorKey));
      const ordered = [...due.slice(startIdx), ...due.slice(0, startIdx)];
      let processed = 0;
      for (const u of ordered) {
        // Leave room: never start a unit in the last 2 minutes of the budget.
        if (Date.now() > deadline - 2 * 60_000) break;
        const ctrl = new AbortController();
        const kill = setTimeout(() => ctrl.abort(), Math.max(60_000, deadline + 3 * 60_000 - Date.now()));
        try {
          const src = await db.dataSource.findUniqueOrThrow({ where: { key: u.sourceKey }, select: { id: true } });
          const { locked, result } = await withSourceLock(u.sourceKey, async () => {
            const job = await createJob(src.id, u.params, null);
            return runJob(job.id, log, ctrl.signal);
          });
          if (!locked) results.push({ unit: u.key, status: "SKIPPED_LOCKED", fetched: 0, created: 0, updated: 0, failed: 0 });
          else if (result) {
            results.push({ unit: u.key, status: result.status, fetched: result.fetched, created: result.created, updated: result.updated, failed: result.failed, error: result.error || undefined });
            if (result.status === "FAILED") errors.push(`${u.key}: ${result.error.slice(0, 200)}`);
          }
        } catch (e) {
          errors.push(`${u.key}: ${(e as Error).message.slice(0, 200)}`);
          results.push({ unit: u.key, status: "ERROR", fetched: 0, created: 0, updated: 0, failed: 0, error: (e as Error).message.slice(0, 200) });
        } finally {
          clearTimeout(kill);
        }
        processed++;
        await db.platformSetting.upsert({ where: { key: CURSOR_KEY }, create: { key: CURSOR_KEY, value: { after: u.key } }, update: { value: { after: u.key } } });
        await beat(sums(results));
      }
      remaining = ordered.length - processed;
    }
    let indexNow: { submitted: number; status?: number[]; skipped?: string } | null = null;
    if (results.some((r) => r.created + r.updated > 0) || (cleanup?.events ?? 0) > 0) {
      // Tell IndexNow engines (Bing etc.) what this run changed: new/updated events, venues touched by the import,
      // the city pages of both, and events the cleanup removed (their URLs now 301 via EventTombstone, so engines
      // recrawl and drop them). Only changed URLs: resubmitting unchanged ones gets the key throttled. Never fails
      // the run.
      try {
        const since = new Date(started);
        const [changed, venues, removed] = await Promise.all([
          db.event.findMany({
            where: { ...upcomingPublicEventWhere(), updatedAt: { gte: since } },
            select: { slug: true, city: { select: { slug: true } } },
            take: 8_000,
          }),
          db.venue.findMany({
            where: { status: "ACTIVE", adultOnly: false, name: { not: "" }, updatedAt: { gte: since } },
            select: { slug: true, city: { select: { slug: true } } },
            take: 1_000,
          }),
          db.eventTombstone.findMany({ where: { deletedAt: { gte: since } }, select: { slug: true }, take: 1_000 }),
        ]);
        const cities = new Set([...changed, ...venues].map((x) => x.city.slug));
        const urls = [
          ...changed.map((e) => eventUrl(e.slug)),
          ...venues.map((v) => venueUrl(v.slug)),
          ...[...cities].map(cityUrl),
          ...removed.map((e) => eventUrl(e.slug)),
        ];
        const r = urls.length ? await submitIndexNow(urls) : { submitted: 0, batches: [] };
        indexNow = { submitted: r.submitted, status: r.batches.map((b) => b.status), skipped: r.skipped };
        log("info", "indexnow submitted", { runId, ...indexNow });
      } catch (e) {
        log("warn", "indexnow failed", { runId, error: (e as Error).message.slice(0, 200) });
      }
    }
    const t = sums(results);
    const status = errors.length === 0 ? "SUCCEEDED" : t.created + t.updated > 0 || results.some((r) => r.status === "SUCCEEDED") || cleanup ? "PARTIAL" : "FAILED";
    const run = await db.jobRun.update({
      where: { id: runId },
      data: {
        ...t, status, error: errors.join("\n").slice(0, 4000), finishedAt: new Date(), heartbeatAt: new Date(),
        details: { cleanup, indexNow, results, remainingDue: remaining, ms: Date.now() - started } as Prisma.InputJsonValue,
      },
    });
    log(status === "FAILED" ? "error" : "info", "refresh job finished", { runId, status, ...t, eventsDeleted: cleanup?.events ?? 0, remainingDue: remaining, errors: errors.length });
    if (errors.length)
      await refreshFailed(status, {
        run: runId, deleted: cleanup?.events ?? 0, units: t.units, created: t.created, failed: t.failed, errors: errors.slice(0, 3).join(" | "),
      });
    // Daily import digest 07:00, KPI digest 07:05, weekly SEO report and cost check (no separate scheduler).
    await runScheduledReports();
    return run;
  } catch (e) {
    const msg = (e as Error).message.slice(0, 1000);
    log("error", "refresh job crashed", { runId, error: msg });
    await db.jobRun.update({ where: { id: runId }, data: { status: "FAILED", error: msg, finishedAt: new Date() } }).catch(() => {});
    await refreshFailed("FAILED", { run: runId, error: msg });
    throw e;
  } finally {
    clearInterval(timer);
  }
}

function sums(r: UnitResult[]) {
  return {
    units: r.length,
    fetched: r.reduce((a, x) => a + x.fetched, 0),
    created: r.reduce((a, x) => a + x.created, 0),
    updated: r.reduce((a, x) => a + x.updated, 0),
    failed: r.reduce((a, x) => a + x.failed, 0),
  };
}

/** Claim + run (CLI and HTTP). Returns null when another run is active. */
export async function runRefresh(opts: RunOptions = {}) {
  const run = await startRun(opts.trigger ?? "cli");
  if (!run) return null;
  return executeRun(run.id, opts);
}
