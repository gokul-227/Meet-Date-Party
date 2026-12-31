import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("local seed explains code sign-in", () => {
  assert.match(read("prisma/seed.ts"), /Sign in with an email code/);
});

test("report lookups retain both schema and migration indexes", () => {
  const model = read("prisma/schema.prisma").match(/model Report\s*\{([^}]+)\}/)?.[1] ?? "";
  const sql = read("prisma/migrations/20261225090000_report_indexes/migration.sql");
  for (const fields of [["targetType", "targetId", "status"], ["reporterId"]]) {
    assert.ok(model.includes("@@index([" + fields.join(", ") + "])"));
    assert.ok(sql.includes('ON "Report"("' + fields.join('", "') + '")'));
  }
});

test("hub actions use the current theme surface", () => {
  const rule = read("src/components/hubs/hubs.css").match(/\.hub-btn--white\s*\{([^}]+)\}/)?.[1];
  assert.match(rule ?? "", /background:\s*var\(--surface\)/);
});
