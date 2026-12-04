import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: () => { throw new Error("db must not be touched before authorization"); } }) }));
import type { User } from "@prisma/client";
import { adminHandler, reportsHandler, ADMIN_MODULES } from "@/lib/discovery/handlers/admin";
import { creatorHandler } from "@/lib/discovery/handlers/creator";
import type { Ctx } from "@/lib/discovery/http";
import { HttpError } from "@/lib/security";

const user = (role: User["role"]) => ({ id: "u1", role, suspended: false, emailVerifiedAt: new Date() }) as User;
function ctx(path: string[], method: "GET" | "POST", u: User | null): Ctx {
  const url = new URL("http://localhost/api/" + path.join("/"));
  return { req: new Request(url, { method, body: method === "POST" ? "{}" : undefined }), method, path, route: path.join("/"), url, user: u };
}
async function statusOf(p: Promise<unknown>) {
  try {
    await p;
    return 200;
  } catch (e) {
    return e instanceof HttpError ? e.status : String(e);
  }
}
const routes: string[][] = [
  ...ADMIN_MODULES.map((m) => ["admin-v2", m]),
  ["admin-v2", "events", "x", "publish"], ["admin-v2", "events", "x", "reject"], ["admin-v2", "events", "x", "feature"],
  ["admin-v2", "venues", "x", "approve"], ["admin-v2", "venues", "x", "revoke-claim"], ["admin-v2", "organizers", "x", "verify"],
  ["admin-v2", "communities", "x", "remove"], ["admin-v2", "reports", "x", "resolve"], ["admin-v2", "age", "x", "approve"],
  ["admin-v2", "payouts", "x", "approve"], ["admin-v2", "categories", "seed"], ["admin-v2", "categories", "x", "update"],
  ["admin-v2", "unknown-module"],
];

describe("admin-v2 authorization", () => {
  for (const r of routes)
    for (const method of ["GET", "POST"] as const) {
      it(`${method} ${r.join("/")}: 401 anonymous, 403 subscriber and creator`, async () => {
        expect(await statusOf(adminHandler(ctx(r, method, null)))).toBe(401);
        expect(await statusOf(adminHandler(ctx(r, method, user("SUBSCRIBER"))))).toBe(403);
        expect(await statusOf(adminHandler(ctx(r, method, user("CREATOR"))))).toBe(403);
      });
    }
  it("ignores other prefixes", async () => {
    expect(await adminHandler(ctx(["events"], "GET", user("ADMIN")))).toBeNull();
  });
  it("reports-v2 requires sign-in", async () => {
    expect(await statusOf(reportsHandler(ctx(["reports-v2"], "POST", null)))).toBe(401);
  });
});

describe("creator handler routing", () => {
  it("returns null for legacy creator/* routes", async () => {
    for (const r of [["creator", "dashboard"], ["creator", "earnings"], ["creator", "posts"], ["creator"]])
      expect(await creatorHandler(ctx(r, "GET", user("CREATOR")))).toBeNull();
  });
  it("requires creator role for creator/tiers, earnings-v2 and analytics-v2", async () => {
    for (const r of [["creator", "tiers"], ["creator", "earnings-v2"], ["creator", "analytics-v2"]]) {
      expect(await statusOf(creatorHandler(ctx(r, "GET", null)))).toBe(401);
      expect(await statusOf(creatorHandler(ctx(r, "GET", user("SUBSCRIBER"))))).toBe(403);
    }
  });
  it("tips and PPV purchases need sign-in", async () => {
    expect(await statusOf(creatorHandler(ctx(["tips"], "POST", null)))).toBe(401);
    expect(await statusOf(creatorHandler(ctx(["ppv", "p1", "purchase"], "POST", null)))).toBe(401);
  });
});
