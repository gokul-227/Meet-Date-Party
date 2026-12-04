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
if (production) {
  // Hosts like Render free have no pre-deploy hook: apply the shared-DB migrations at boot.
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
const dating = run(
  process.execPath,
  [path.join(root, "node_modules/tsx/dist/cli.mjs"), "src/server/main.ts"],
  path.join(root, "modules/dating"),
  datingEnv,
);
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
let closing = false;
function close(code = 0) {
  if (closing) return;
  closing = true;
  for (const c of children) if (c.exitCode === null) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 400).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => close());
for (const c of [dating, web]) c.on("exit", (code) => close(code || 0));
console.log(
  `Meet-Date-Party: ${base.APP_URL}; private dating service 127.0.0.1:${datingPort}`,
);
