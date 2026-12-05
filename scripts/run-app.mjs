import { spawn } from "node:child_process";
import path from "node:path";
try {
  process.loadEnvFile();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
const root = path.resolve(import.meta.dirname, "..");
const production = process.argv.includes("--production");
const port = process.env.PORT || "3100",
  datingPort = process.env.DATING_PORT || "3089";
const base = {
  ...process.env,
  NODE_ENV: production ? "production" : "development",
  APP_URL: process.env.APP_URL || `http://127.0.0.1:${port}`,
  DATING_PORT: datingPort,
};
const datingEnv = {
  ...base,
  DATABASE_URL:
    process.env.DATING_DATABASE_URL ||
    "postgres://pairly:pairly_local@127.0.0.1:55439/pairly",
  UNIFIED_DATABASE_URL: process.env.DATABASE_URL,
  APP_ORIGIN: base.APP_URL,
  PORT: datingPort,
  HOST: "127.0.0.1",
  PAIRLY_TEST_RATE_LIMIT_MAX: process.env.PAIRLY_TEST_RATE_LIMIT_MAX || "1000",
};
if (!base.DATABASE_URL)
  throw new Error("Configure DATABASE_URL for the shared account database");
const children = [];
function run(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: "inherit" });
  children.push(child);
  return child;
}
/**
 * True when every folder in prisma/migrations is recorded as applied in _prisma_migrations. Lets a normal restart
 * (Render free sleeps after 15 min idle) skip the Prisma CLI, which takes several seconds of CPU to boot on 0.1 CPU.
 * Any doubt (no table, connection error, failed/rolled-back rows) answers false and migrate deploy runs as before.
 */
async function migrationsUpToDate() {
  try {
    const { readdir } = await import("node:fs/promises");
    const dirs = (await readdir(path.join(root, "prisma/migrations"), { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: base.DATABASE_URL, connectionTimeoutMillis: 10_000 });
    await client.connect();
    try {
      const { rows } = await client.query(
        'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      );
      const applied = new Set(rows.map((r) => r.migration_name));
      return dirs.every((d) => applied.has(d));
    } finally {
      await client.end().catch(() => {});
    }
  } catch {
    return false;
  }
}
const bootStarted = Date.now();
if (production) {
  // Hosts like Render free have no pre-deploy hook: apply the shared-DB migrations at boot, but only when needed.
  if (process.env.FORCE_MIGRATE !== "1" && (await migrationsUpToDate())) {
    console.log(`Prisma migrations up to date; skipping migrate deploy (${Date.now() - bootStarted} ms)`);
  } else {
    const prismaMigrate = run(
      process.execPath,
      [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"],
      root,
      base,
    );
    await new Promise((resolve, reject) =>
      prismaMigrate.once("exit", (code) =>
        code === 0 ? resolve() : reject(new Error("Prisma migrate deploy failed")),
      ),
    );
  }
}
const web = run(
  process.execPath,
  [
    path.join(root, "node_modules/next/dist/bin/next"),
    production ? "start" : "dev",
    "--hostname",
    process.env.HOST || "127.0.0.1",
    "--port",
    port,
  ],
  root,
  base,
);
// The dating service (own DB migration + Fastify via tsx) starts once the web server answers, so a cold start
// serves pages first; /api/dating/* is unavailable for those first seconds only.
async function startDating() {
  const migration = run(
    process.execPath,
    [path.join(root, "node_modules/tsx/dist/cli.mjs"), "scripts/migrate.ts"],
    path.join(root, "modules/dating"),
    datingEnv,
  );
  await new Promise((resolve, reject) =>
    migration.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error("Dating migration failed")),
    ),
  );
  if (closing) return;
  const dating = run(
    process.execPath,
    [path.join(root, "node_modules/tsx/dist/cli.mjs"), "src/server/main.ts"],
    path.join(root, "modules/dating"),
    datingEnv,
  );
  dating.on("exit", (code) => close(code || 0));
}
async function waitForWeb() {
  const url = `http://127.0.0.1:${port}/api/health`;
  for (let i = 0; i < 600 && !closing; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (r.status < 500) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log(`web ready in ${Date.now() - bootStarted} ms`);
}
let closing = false;
function close(code = 0) {
  if (closing) return;
  closing = true;
  for (const c of children) if (c.exitCode === null) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 400).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => close());
web.on("exit", (code) => close(code || 0));
void waitForWeb()
  .then(() => (closing ? undefined : startDating()))
  .catch((e) => {
    console.error(e);
    close(1);
  });
console.log(
  `Meet-Date-Party: ${base.APP_URL}; private dating service 127.0.0.1:${datingPort}`,
);
