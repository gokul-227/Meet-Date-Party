// F077: dashboard charts use the parameterised $queryRaw tag, never $queryRawUnsafe.
import { readFileSync } from "node:fs";
import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn(async () => [{ d: new Date(), n: BigInt(2) }]);
const queryRawUnsafe = vi.fn();
vi.mock("@/lib/db", () => ({ db: { $queryRaw: queryRaw, $queryRawUnsafe: queryRawUnsafe } }));
vi.mock("@/lib/slack-ops", () => ({ DEPLOY_KEY: "k", gitSha: () => "x", usage: async () => [] }));

describe("admin dashboard series SQL", () => {
  it("binds the date as a parameter and takes table names from a fixed list", async () => {
    const { charts } = await import("@/lib/admin/dashboard");
    const out = await charts();
    expect(out.signups).toHaveLength(30);
    expect(queryRawUnsafe).not.toHaveBeenCalled();
    expect(queryRaw).toHaveBeenCalledTimes(3);
    const sqls = queryRaw.mock.calls.map((c) => {
      const [strings, ...values] = c as unknown as [TemplateStringsArray, ...unknown[]];
      return Prisma.sql(strings, ...values);
    });
    for (const sql of sqls) {
      expect(sql.values).toHaveLength(1);
      expect(sql.values[0]).toBeInstanceOf(Date);
      expect(sql.text).toContain('"createdAt" >= $1');
    }
    expect(sqls.map((s) => s.text.match(/FROM ("\w+")/)?.[1])).toEqual(['"User"', '"Post"', '"Event"']);
  });

  it("the dashboard does not use the unsafe raw query helpers", () => {
    expect(readFileSync("src/lib/admin/dashboard.ts", "utf8")).not.toMatch(/\$(query|execute)RawUnsafe/);
  });
});
