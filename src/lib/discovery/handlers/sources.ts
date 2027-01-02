// Admin data-source API (PART 6.5, ADR-007). Prefix `admin-sources`; every route requires admin().
// API keys are write-only: responses carry hasApiKey, never the ciphertext or plaintext.
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, HttpError } from "@/lib/security";
import { requirePermission } from "@/lib/admin/permissions";
import { admin, body, idSchema, ok, q, qInt, type Handler } from "../http";
import { canEncrypt, encryptSecret } from "@/lib/aggregation/crypto";
import { CONNECTORS, connectorInfo, getConnector, seedSources } from "@/lib/aggregation/registry";
import { activeJob, createJob, jsonLog, runJob, withSourceLock } from "@/lib/aggregation/pipeline";
import { mergeDuplicate } from "@/lib/aggregation/merge";

const sourceSelect = {
  id: true, key: true, name: true, connector: true, entity: true, enabled: true, config: true, license: true, licenseUrl: true,
  attribution: true, commercialUse: true, syncIntervalMinutes: true, lastSyncAt: true, lastStatus: true, nextSyncAt: true,
  createdAt: true, updatedAt: true, apiKeyCiphertext: true,
} as const;
type SourceRow = Prisma.DataSourceGetPayload<{ select: typeof sourceSelect }>;
const present = ({ apiKeyCiphertext, ...s }: SourceRow) => ({
  ...s,
  hasApiKey: !!apiKeyCiphertext,
  needsApiKey: getConnector(s.connector)?.needsApiKey ?? false,
});

const commercial = z.enum(["ALLOWED", "RESTRICTED", "UNVERIFIED"]);
const configSchema = z.record(z.string(), z.unknown()).refine((c) => JSON.stringify(c).length <= 8000, "Config too large.");
const createSchema = z.object({
  connector: z.string().max(60),
  key: z.string().min(2).max(80).regex(/^[a-z0-9][a-z0-9:_-]*$/, "Lowercase letters, digits, - _ and : only."),
  name: z.string().min(1).max(120),
  config: configSchema.default({}),
  license: z.string().max(200).optional(),
  licenseUrl: z.string().max(500).optional(),
  attribution: z.string().max(300).optional(),
  commercialUse: commercial.optional(),
  syncIntervalMinutes: z.number().int().min(15).max(525_600).default(1440),
});
const updateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  config: configSchema.optional(),
  license: z.string().max(200).optional(),
  licenseUrl: z.string().max(500).optional(),
  attribution: z.string().max(300).optional(),
  commercialUse: commercial.optional(),
  syncIntervalMinutes: z.number().int().min(15).max(525_600).optional(),
});
const keySchema = z.union([z.object({ apiKey: z.string().min(8).max(500) }), z.object({ clear: z.literal(true) })]);
const runSchema = z.object({ params: configSchema.default({}) });

function validateConfig(connectorId: string, config: Record<string, unknown>) {
  const c = getConnector(connectorId);
  if (!c) throw new HttpError(400, "Unknown connector.");
  const r = c.configSchema.safeParse({ ...c.defaultConfig, ...config });
  if (!r.success) throw new HttpError(400, configProblem(r.error.issues));
}

/** What is wrong with a stored configuration, in words, or "" when a run can start with it. */
export function configErrorOf(connectorId: string, config: unknown) {
  const c = getConnector(connectorId);
  if (!c) return "This connector is no longer available.";
  const r = c.configSchema.safeParse({ ...c.defaultConfig, ...((config as Record<string, unknown>) ?? {}) });
  return r.success ? "" : configProblem(r.error.issues);
}

/** Zod issues in words staff can act on: "Check the configuration: citySlug is empty." */
export function configProblem(issues: { path: PropertyKey[]; code: string; message: string; minimum?: unknown }[]) {
  const parts = issues.map((i) => {
    const field = i.path.map(String).join(".") || "the configuration";
    if (i.code === "too_small" && i.minimum === 1) return `${field} is empty`;
    if (i.code === "invalid_type" && /received undefined/.test(i.message)) return `${field} is missing`;
    return `${field}: ${i.message.charAt(0).toLowerCase()}${i.message.slice(1)}`;
  });
  return `Check the configuration: ${parts.join("; ")}.`;
}

async function findSource(id: string) {
  const s = await db.dataSource.findFirst({ where: { OR: [{ id }, { key: id }] }, select: sourceSelect });
  if (!s) throw new HttpError(404, "Data source not found.");
  return s;
}

const running = new Set<string>(); // in-process guard in addition to the DB/advisory-lock guard

async function startRun(sourceId: string, key: string, params: Record<string, unknown>, userId: string) {
  if (running.has(sourceId) || (await activeJob(sourceId))) throw new HttpError(409, "An import for this source is already running.");
  const job = await createJob(sourceId, params, userId);
  running.add(sourceId);
  void withSourceLock(key, () => runJob(job.id, jsonLog))
    .then(async ({ locked }) => {
      if (!locked)
        await db.importJob.update({ where: { id: job.id }, data: { status: "FAILED", error: "Another import of this source is running.", finishedAt: new Date() } });
    })
    .catch(async (e) => {
      jsonLog("error", "run-now failed", { jobId: job.id, error: (e as Error).message });
      await db.importJob.update({ where: { id: job.id }, data: { status: "FAILED", error: (e as Error).message.slice(0, 1000), finishedAt: new Date() } }).catch(() => {});
    })
    .finally(() => running.delete(sourceId));
  return job;
}

async function entityLabels(pairs: { entityType: string; entityId: string }[]) {
  const ids = (t: string) => [...new Set(pairs.filter((p) => p.entityType === t).map((p) => p.entityId))];
  const [venues, events, cities] = await Promise.all([
    db.venue.findMany({ where: { id: { in: ids("VENUE") } }, select: { id: true, slug: true, name: true, status: true, city: { select: { name: true } } } }),
    db.event.findMany({ where: { id: { in: ids("EVENT") } }, select: { id: true, slug: true, title: true, status: true, startsAt: true, city: { select: { name: true } } } }),
    db.city.findMany({ where: { id: { in: ids("CITY") } }, select: { id: true, slug: true, name: true, countryCode: true } }),
  ]);
  const map = new Map<string, { label: string; href: string; status?: string; detail?: string }>();
  for (const v of venues) map.set(v.id, { label: v.name, href: `/venues/${v.slug}`, status: v.status, detail: v.city.name });
  for (const e of events) map.set(e.id, { label: e.title, href: `/events/${e.slug}`, status: e.status, detail: `${e.city.name} · ${e.startsAt.toISOString()}` });
  for (const c of cities) map.set(c.id, { label: `${c.name}, ${c.countryCode}`, href: `/cities/${c.slug}` });
  return map;
}

async function duplicateSide(entityType: string, id: string) {
  if (entityType === "VENUE") {
    const v = await db.venue.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true, category: true, address: true, lat: true, lng: true, website: true, phone: true, openingHours: true, status: true, sourceKey: true, attribution: true, createdAt: true, city: { select: { name: true } }, _count: { select: { outings: true, events: true } } },
    });
    return v && { ...v, city: v.city.name, href: `/venues/${v.slug}` };
  }
  const e = await db.event.findUnique({
    where: { id },
    select: { id: true, slug: true, title: true, category: true, startsAt: true, endsAt: true, venueName: true, address: true, ticketUrl: true, status: true, sourceKey: true, attribution: true, createdAt: true, city: { select: { name: true } }, _count: { select: { rsvps: true, outings: true } } },
  });
  return e && { ...e, name: e.title, city: e.city.name, href: `/events/${e.slug}` };
}

export const sourcesHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "admin-sources") return null;
  const user = admin(ctx);
  requirePermission(user, ctx.method === "GET" ? "content.read" : "data.manage"); // SEC-007
  const [, a, b, c] = ctx.path;
  const GET = ctx.method === "GET", POST = ctx.method === "POST";

  // ── Registry ──
  if (!a && GET) {
    const sources = await db.dataSource.findMany({ orderBy: { createdAt: "asc" }, select: sourceSelect });
    const [records, lastJobs] = await Promise.all([
      db.sourceRecord.groupBy({ by: ["sourceId"], _count: { _all: true } }),
      Promise.all(sources.map((s) => db.importJob.findFirst({ where: { sourceId: s.id }, orderBy: { createdAt: "desc" }, select: { id: true, status: true, fetched: true, created: true, updated: true, unchanged: true, duplicates: true, failed: true, error: true, startedAt: true, finishedAt: true, createdAt: true } }))),
    ]);
    const counts = new Map(records.map((r) => [r.sourceId, r._count._all]));
    return ok({
      sources: sources.map((s, i) => ({ ...present(s), records: counts.get(s.id) ?? 0, lastJob: lastJobs[i], configError: configErrorOf(s.connector, s.config) })),
      connectors: Object.values(CONNECTORS).map(connectorInfo),
      canStoreKeys: canEncrypt(),
    });
  }
  if (a === "connectors" && !b && GET) return ok(Object.values(CONNECTORS).map(connectorInfo));
  if (a === "seed" && !b && POST) {
    const res = await seedSources();
    await audit(user.id, "data_source.seed", "data-sources", JSON.stringify(res.filter((r) => r.created).map((r) => r.key)));
    return ok({ sources: res });
  }
  if (!a && POST) {
    const input = await body(ctx.req, createSchema);
    const conn = getConnector(input.connector);
    if (!conn) throw new HttpError(400, "Unknown connector.");
    validateConfig(conn.id, input.config);
    if (await db.dataSource.findUnique({ where: { key: input.key } })) throw new HttpError(409, "A source with this key already exists.");
    const s = await db.dataSource.create({
      data: {
        key: input.key, name: input.name, connector: conn.id, entity: conn.entity === "CITY" ? "GEO" : conn.entity, enabled: false,
        config: { ...conn.defaultConfig, ...input.config } as Prisma.InputJsonValue, license: input.license ?? conn.license,
        licenseUrl: input.licenseUrl ?? conn.licenseUrl, attribution: input.attribution ?? conn.attribution,
        commercialUse: input.commercialUse ?? "UNVERIFIED", syncIntervalMinutes: input.syncIntervalMinutes,
      },
      select: sourceSelect,
    });
    await audit(user.id, "data_source.create", s.id, JSON.stringify({ key: s.key, connector: s.connector }));
    return ok(present(s), 201);
  }

  // ── Jobs ──
  if (a === "jobs" && GET) {
    if (b) {
      const job = await db.importJob.findUnique({
        where: { id: idSchema.parse(b) },
        include: { source: { select: { key: true, name: true } }, triggeredBy: { select: { username: true } }, errors: { orderBy: { createdAt: "asc" }, take: 500 } },
      });
      if (!job) throw new HttpError(404, "Import job not found.");
      return ok(job);
    }
    const where: Prisma.ImportJobWhereInput = {};
    const sid = q(ctx, "sourceId"), status = q(ctx, "status", 20);
    if (sid) where.sourceId = sid;
    if (status) where.status = status;
    const take = qInt(ctx, "limit", 25, 1, 100), page = qInt(ctx, "page", 1, 1, 1000);
    const [items, total] = await Promise.all([
      db.importJob.findMany({ where, orderBy: { createdAt: "desc" }, take, skip: (page - 1) * take, include: { source: { select: { key: true, name: true } }, triggeredBy: { select: { username: true } } } }),
      db.importJob.count({ where }),
    ]);
    return ok({ items, total, page, pages: Math.max(1, Math.ceil(total / take)) });
  }

  // ── Duplicates ──
  if (a === "duplicates") {
    if (!b && GET) {
      const status = (q(ctx, "status", 20) ?? "OPEN").toUpperCase();
      const entityType = q(ctx, "entityType", 10)?.toUpperCase();
      const where: Prisma.DuplicateCandidateWhereInput = { status, ...(entityType ? { entityType } : {}) };
      const take = qInt(ctx, "limit", 20, 1, 50), page = qInt(ctx, "page", 1, 1, 1000);
      const [rows, total] = await Promise.all([db.duplicateCandidate.findMany({ where, orderBy: [{ score: "desc" }, { createdAt: "desc" }], take, skip: (page - 1) * take }), db.duplicateCandidate.count({ where })]);
      const items = await Promise.all(rows.map(async (r) => ({ ...r, primary: await duplicateSide(r.entityType, r.primaryId), duplicate: await duplicateSide(r.entityType, r.duplicateId) })));
      return ok({ items, total, page, pages: Math.max(1, Math.ceil(total / take)) });
    }
    if (b && (c === "merge" || c === "dismiss") && POST) {
      const id = idSchema.parse(b);
      if (c === "dismiss") {
        const d = await db.duplicateCandidate.findUnique({ where: { id } });
        if (!d) throw new HttpError(404, "Duplicate candidate not found.");
        if (d.status !== "OPEN") throw new HttpError(409, "Candidate already resolved.");
        await db.duplicateCandidate.update({ where: { id }, data: { status: "DISMISSED" } });
        await audit(user.id, "duplicate.dismiss", id, `${d.entityType} ${d.primaryId} / ${d.duplicateId}`);
        return ok({ ok: true });
      }
      try {
        const r = await mergeDuplicate(id);
        await audit(user.id, "duplicate.merge", id, JSON.stringify({ entityType: r.candidate.entityType, keep: r.candidate.primaryId, hidden: r.candidate.duplicateId, moved: r.moved }));
        return ok({ ok: true, moved: r.moved });
      } catch (e) {
        if ((e as Error).message === "NOT_FOUND") throw new HttpError(404, "Duplicate candidate not found.");
        if ((e as Error).message === "NOT_OPEN") throw new HttpError(409, "Candidate already resolved.");
        throw e;
      }
    }
    return null;
  }

  // ── Coverage ──
  if (a === "coverage" && !b && GET) {
    const key = q(ctx, "sourceKey", 80);
    const filter = key ? Prisma.sql`AND x."sourceKey" = ${key}` : Prisma.sql`AND x."sourceKey" IS NOT NULL`;
    const [venues, events] = await Promise.all([
      db.$queryRaw<{ slug: string; name: string; countryCode: string; category: string; n: number }[]>`
        SELECT c."slug", c."name", c."countryCode", x."category"::text AS category, COUNT(*)::int AS n
        FROM "Venue" x JOIN "City" c ON c."id" = x."cityId" WHERE x."status" <> 'HIDDEN' ${filter}
        GROUP BY 1, 2, 3, 4 ORDER BY 1`,
      db.$queryRaw<{ slug: string; name: string; countryCode: string; category: string; n: number }[]>`
        SELECT c."slug", c."name", c."countryCode", x."category" AS category, COUNT(*)::int AS n
        FROM "Event" x JOIN "City" c ON c."id" = x."cityId" WHERE x."status" = 'PUBLISHED' AND x."startsAt" >= now() - interval '1 day' ${filter}
        GROUP BY 1, 2, 3, 4 ORDER BY 1`,
    ]);
    const byCity = new Map<string, { slug: string; name: string; countryCode: string; venues: Record<string, number>; events: Record<string, number>; venueTotal: number; eventTotal: number }>();
    const row = (r: { slug: string; name: string; countryCode: string }) => {
      if (!byCity.has(r.slug)) byCity.set(r.slug, { slug: r.slug, name: r.name, countryCode: r.countryCode, venues: {}, events: {}, venueTotal: 0, eventTotal: 0 });
      return byCity.get(r.slug)!;
    };
    for (const r of venues) {
      const x = row(r);
      x.venues[r.category] = r.n;
      x.venueTotal += r.n;
    }
    for (const r of events) {
      const x = row(r);
      x.events[r.category] = r.n;
      x.eventTotal += r.n;
    }
    return ok({ cities: [...byCity.values()].sort((p, q2) => q2.venueTotal + q2.eventTotal - (p.venueTotal + p.eventTotal)) });
  }

  // ── Geography summary (/admin/geo) ──
  if (a === "geo" && !b && GET) {
    const [countries, regions, cities, featured, bigCities] = await Promise.all([
      db.country.count(),
      db.region.count(),
      db.city.count(),
      db.city.findMany({ where: { featured: true }, orderBy: { population: "desc" }, select: { slug: true, name: true, countryCode: true, population: true, timezone: true, wikidataId: true, geonamesId: true, _count: { select: { venues: true, events: true } } } }),
      db.city.groupBy({ by: ["countryCode"], _count: { _all: true }, orderBy: { _count: { countryCode: "desc" } }, take: 15 }),
    ]);
    const withWikidata = await db.city.count({ where: { wikidataId: { not: null } } });
    return ok({ countries, regions, cities, withWikidata, featured, topCountries: bigCities.map((r) => ({ countryCode: r.countryCode, cities: r._count._all })) });
  }

  // ── Per-source routes: admin-sources/:id[/action] ──
  if (!a) return null;
  if (["jobs", "duplicates", "coverage", "geo", "connectors", "seed"].includes(a)) return null;
  const src = await findSource(idSchema.parse(a));

  if (!b && GET) {
    const recordCount = await db.sourceRecord.count({ where: { sourceId: src.id } });
    return ok({ ...present(src), records: recordCount, connectorInfo: getConnector(src.connector) ? connectorInfo(getConnector(src.connector)!) : null });
  }
  if (b === "update" && POST) {
    const input = await body(ctx.req, updateSchema);
    if (input.config) validateConfig(src.connector, input.config);
    if (input.enabled === true && !(input.license ?? src.license).trim()) throw new HttpError(400, "Record the licence before enabling this source.");
    if (input.enabled === true && getConnector(src.connector)?.needsApiKey && !src.apiKeyCiphertext) throw new HttpError(400, "Store an API key before enabling this source.");
    const data: Prisma.DataSourceUpdateInput = { ...input, config: input.config as Prisma.InputJsonValue | undefined };
    if (input.enabled === true && !src.enabled) data.nextSyncAt = new Date();
    if (input.enabled === false) data.nextSyncAt = null;
    if (input.syncIntervalMinutes && src.lastSyncAt && (input.enabled ?? src.enabled))
      data.nextSyncAt = new Date(src.lastSyncAt.getTime() + input.syncIntervalMinutes * 60_000);
    const s = await db.dataSource.update({ where: { id: src.id }, data, select: sourceSelect });
    const diff = Object.fromEntries(Object.keys(input).map((k) => [k, { from: (src as Record<string, unknown>)[k], to: (input as Record<string, unknown>)[k] }]));
    await audit(user.id, "data_source.update", src.id, JSON.stringify(diff).slice(0, 4000));
    return ok(present(s));
  }
  if (b === "key" && POST) {
    const input = await body(ctx.req, keySchema);
    if ("clear" in input) {
      await db.dataSource.update({ where: { id: src.id }, data: { apiKeyCiphertext: null, ...(getConnector(src.connector)?.needsApiKey ? { enabled: false, nextSyncAt: null } : {}) } });
      await audit(user.id, "data_source.key_clear", src.id, src.key);
      return ok({ hasApiKey: false });
    }
    if (!canEncrypt()) throw new HttpError(503, "DATA_SOURCE_SECRET is not configured on the server, so API keys cannot be stored.");
    await db.dataSource.update({ where: { id: src.id }, data: { apiKeyCiphertext: encryptSecret(input.apiKey.trim()) } });
    await audit(user.id, "data_source.key_set", src.id, src.key);
    return ok({ hasApiKey: true });
  }
  if (b === "run" && POST) {
    const input = await body(ctx.req, runSchema);
    const conn = getConnector(src.connector);
    if (!conn) throw new HttpError(400, "Unknown connector.");
    validateConfig(src.connector, { ...(src.config as Record<string, unknown>), ...input.params });
    if (conn.needsApiKey && !src.apiKeyCiphertext) throw new HttpError(400, "Store an API key before running this source.");
    if (!src.license.trim()) throw new HttpError(400, "Record the licence before running this source.");
    const job = await startRun(src.id, src.key, input.params, user.id);
    await audit(user.id, "data_source.run", src.id, JSON.stringify({ jobId: job.id, params: input.params }).slice(0, 2000));
    return ok({ jobId: job.id, status: job.status }, 202);
  }
  if (b === "records" && GET) {
    const take = qInt(ctx, "limit", 25, 1, 100), page = qInt(ctx, "page", 1, 1, 10000);
    const [rows, total] = await Promise.all([
      db.sourceRecord.findMany({ where: { sourceId: src.id }, orderBy: { lastSeenAt: "desc" }, take, skip: (page - 1) * take }),
      db.sourceRecord.count({ where: { sourceId: src.id } }),
    ]);
    const labels = await entityLabels(rows);
    return ok({ items: rows.map((r) => ({ ...r, entity: labels.get(r.entityId) ?? null })), total, page, pages: Math.max(1, Math.ceil(total / take)) });
  }
  return null;
};
