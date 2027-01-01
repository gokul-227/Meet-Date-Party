import { spawn } from "node:child_process";
import path from "node:path";
try {
  process.loadEnvFile();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
const command = process.argv[2],
  root = path.resolve(import.meta.dirname, "..");
const args =
  command === "migrate"
    ? ["scripts/migrate.ts"]
    : command === "seed"
      ? ["scripts/seed.ts"]
      : command === "test"
        ? ["--test", "tests/backend.test.ts", "tests/unified.test.ts", "tests/discovery-equivalence.test.ts", "tests/retention.test.ts", "tests/realtime.test.ts"]
        : null;
if (!args) throw new Error("Expected migrate, seed or test");
const child = spawn(
  process.execPath,
  [path.join(root, "node_modules/tsx/dist/cli.mjs"), ...args],
  {
    cwd: path.join(root, "modules/dating"),
    env: {
      ...process.env,
      DATABASE_URL:
        process.env.DATING_DATABASE_URL ||
        "postgres://pairly:pairly_local@127.0.0.1:55439/pairly",
      UNIFIED_DATABASE_URL: "",
      // The suite sends every request from one address; production ignores this (see modules/dating/TESTING.md).
      ...(command === "test" ? { PAIRLY_TEST_RATE_LIMIT_MAX: process.env.PAIRLY_TEST_RATE_LIMIT_MAX || "1000" } : {}),
    },
    stdio: "inherit",
  },
);
child.on("exit", (code) => process.exit(code || 0));
