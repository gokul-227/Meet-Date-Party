import { PrismaClient } from "@prisma/client";

/**
 * Runtime connection string. On Neon the app talks to the PgBouncer pooler endpoint (`<endpoint>-pooler.…`) with a
 * small Prisma pool: Render free has one slow CPU, so more than a handful of parallel queries only queues CPU work,
 * and the pooler keeps Neon's compute connection count flat across restarts. Migrations (prisma migrate deploy in
 * scripts/run-app.mjs) keep using DATABASE_URL as-is, since they need a direct, session-mode connection.
 */
export function runtimeDatabaseUrl(raw = process.env.DATABASE_URL): string | undefined {
  if (!raw) return raw;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  if (u.hostname.endsWith(".neon.tech") && process.env.DB_POOLER !== "0") {
    const [endpoint, ...rest] = u.hostname.split(".");
    if (!endpoint.endsWith("-pooler")) u.hostname = [endpoint + "-pooler", ...rest].join(".");
    if (!u.searchParams.has("pgbouncer")) u.searchParams.set("pgbouncer", "true");
  }
  if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", process.env.DB_POOL_SIZE || "5");
  if (!u.searchParams.has("pool_timeout")) u.searchParams.set("pool_timeout", "20");
  return u.toString();
}

const globalDb = globalThis as unknown as { db?: PrismaClient };
const url = runtimeDatabaseUrl();
export const db = globalDb.db ?? new PrismaClient(url ? { datasourceUrl: url } : undefined);
if (process.env.NODE_ENV !== "production") globalDb.db = db;
