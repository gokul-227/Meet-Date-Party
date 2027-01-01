import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Vitest resolves packages like the web build. The job worker runs under plain Node + tsx, which resolves some of
// them differently, so load every module the worker imports the way production does.
test("every module the job worker imports loads under tsx", () => {
  const source = readFileSync("scripts/job-worker.ts", "utf8");
  const modules = [...source.matchAll(/^import .* from "(@\/[^"]+)";$/gm)].map((m) => m[1]);
  expect(modules.length).toBeGreaterThan(5);
  const code = `${modules.map((m) => `await import(${JSON.stringify(m.replace("@/", `${process.cwd()}/src/`) + ".ts")});`).join("\n")}
    const { occursOn } = await import(${JSON.stringify(`${process.cwd()}/src/lib/discovery/occurrences.ts`)});
    console.log("loaded", occursOn({ recurrence: "RRULE:FREQ=WEEKLY", timezone: "UTC", startsAt: new Date("2027-01-01T10:00:00Z") }, "2027-01-08"));
    process.exit(0);`;
  const out = execFileSync("node_modules/.bin/tsx", ["--input-type=module", "-e", code], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: "postgres://x:x@127.0.0.1:1/x", DATING_DATABASE_URL: "postgres://x:x@127.0.0.1:1/x", REDIS_URL: "", SENTRY_DSN: "" },
  });
  expect(out).toContain("loaded true");
}, 60_000);
