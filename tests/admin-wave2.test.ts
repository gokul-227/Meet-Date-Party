import { describe, it, expect, vi, beforeEach } from "vitest";

// Transaction-aware fake db: rows written inside $transaction(fn) are buffered and only "committed" if fn resolves.
const committed: string[] = [];
let failOn: string | null = null;
function model(name: string, sink: string[]) {
  return new Proxy({}, {
    get: (_t, op: string) => async (args?: { where?: { id?: string } }) => {
      if (failOn === `${name}.${op}`) throw new Error("boom");
      sink.push(`${name}.${op}`);
      if (op === "findUnique") return { id: args?.where?.id ?? "x", username: "target", role: "SUBSCRIBER", staffRole: null, suspended: false, email: "jane.doe@example.com", name: "Post", title: "T", ownerId: "o", status: "OPEN", notes: [] };
      if (op === "deleteMany" || op === "updateMany") return { count: 1 };
      if (op === "findMany") return [];
      if (op === "count") return 0;
      return { id: "new" };
    },
  });
}
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, {
    get: (_t, name: string) =>
      name === "$transaction"
        ? async (fn: (tx: unknown) => Promise<unknown>) => {
            const buf: string[] = [];
            const r = await fn(new Proxy({}, { get: (_x, n: string) => model(n, buf) }));
            committed.push(...buf);
            return r;
          }
        : model(name, committed),
  }),
}));
vi.mock("@/lib/slack", () => ({ notifySecurity: vi.fn(), notifyPayment: vi.fn(), notifyModeration: vi.fn() }));

import type { User } from "@prisma/client";
import { adminHostDecision, isAdminApi } from "@/lib/discovery/admin-host";
import { can, consolePermission, adminV2Permission, legacyActionPermission, permissionsOf, staffTier, STEP_UP } from "@/lib/admin/permissions";
import { consoleHandler } from "@/lib/admin/handler";
import { setSuspended, setRole, maskEmail } from "@/lib/admin/users";
import { setPostRemoved } from "@/lib/admin/content";
import { deleteFlag } from "@/lib/admin/platform";
import { maskIp } from "@/lib/admin/support";
import { HttpError } from "@/lib/security";
import type { Ctx } from "@/lib/discovery/http";

const H = "admin.meet-date-party.com";
const staff = (staffRole: User["staffRole"], extra: Partial<User> = {}) => ({ id: "me", username: "me", email: "me@x.test", role: "ADMIN", staffRole, suspended: false, ...extra }) as User;
function ctx(path: string[], method: "GET" | "POST", u: User | null, body = "{}"): Ctx {
  const url = new URL("http://localhost/api/" + path.join("/"));
  return { req: new Request(url, { method, body: method === "POST" ? body : undefined }), method, path, route: path.join("/"), url, user: u, staffVerified: true };
}
async function statusOf(p: Promise<unknown>) {
  try {
    const r = await p;
    return r instanceof Response ? r.status : 200;
  } catch (e) {
    return e instanceof HttpError ? e.status : String(e);
  }
}
beforeEach(() => {
  committed.length = 0;
  failOn = null;
});

describe("SEC-008 admin APIs only on the admin host", () => {
  const apis = ["/api/console/users", "/api/admin-v2/overview", "/api/admin/action", "/api/admin", "/api/admin-sources/sources", "/api/dating/v1/admin/reports", "/API/Console/x"];
  it("404s every admin API prefix on the public host", () => {
    for (const p of apis) expect(adminHostDecision("meet-date-party.com", p, H)).toEqual({ kind: "notFound" });
  });
  it("serves them on the admin host", () => {
    for (const p of apis.slice(0, -1)) expect(adminHostDecision(H, p, H)).toEqual({ kind: "next" });
  });
  it("leaves public APIs and look-alikes alone", () => {
    for (const p of ["/api/reports-v2", "/api/administrator", "/api/admins", "/api/events", "/api/dating/v1/discovery", "/api/consoles"]) {
      expect(isAdminApi(p)).toBe(false);
      expect(adminHostDecision("meet-date-party.com", p, H)).toEqual({ kind: "next" });
    }
  });
});

describe("SEC-007 staff tiers", () => {
  it("non-staff and suspended staff have no tier", () => {
    expect(staffTier({ role: "CREATOR", suspended: false, staffRole: "OWNER" })).toBeNull();
    expect(staffTier(staff("OWNER", { suspended: true }))).toBeNull();
    expect(staffTier(staff(null))).toBe("ADMIN"); // pre-migration staff keep day-to-day access
  });
  it("is cumulative and least-privileged", () => {
    expect(can(staff("SUPPORT"), "users.read")).toBe(true);
    expect(can(staff("SUPPORT"), "users.suspend")).toBe(false);
    expect(can(staff("MODERATOR"), "content.moderate")).toBe(true);
    expect(can(staff("MODERATOR"), "billing.manage")).toBe(false);
    expect(can(staff("ADMIN"), "billing.manage")).toBe(true);
    expect(can(staff("ADMIN"), "staff.manage")).toBe(false);
    expect(can(staff(null), "staff.manage")).toBe(false);
    expect(can(staff("OWNER"), "staff.manage")).toBe(true);
    expect(permissionsOf(staff("OWNER")).length).toBeGreaterThan(permissionsOf(staff("SUPPORT")).length);
  });
  it("maps routes, failing closed to OWNER for unknown ones", () => {
    expect(consolePermission("POST", "billing", "refund")).toBe("billing.manage");
    expect(consolePermission("POST", "users", "u1", "suspend")).toBe("users.suspend");
    expect(consolePermission("GET", "nope")).toBe("staff.manage");
    expect(adminV2Permission("POST", "reports")).toBe("reports.manage");
    expect(adminV2Permission("POST", "mystery")).toBe("staff.manage");
    expect(legacyActionPermission("role", "ADMIN")).toBe("staff.manage");
    expect(legacyActionPermission("role", "CREATOR")).toBe("users.role");
    expect(STEP_UP.has("users:delete") && STEP_UP.has("billing:refund")).toBe(true);
  });
  it("console: SUPPORT reads users but cannot suspend, refund or flip flags (403 before any write)", async () => {
    expect(await statusOf(consoleHandler(ctx(["console", "users"], "GET", staff("SUPPORT"))))).toBe(200);
    expect(await statusOf(consoleHandler(ctx(["console", "users", "u1", "suspend"], "POST", staff("SUPPORT"), '{"reason":"spam spam"}')))).toBe(403);
    expect(await statusOf(consoleHandler(ctx(["console", "billing", "refund"], "POST", staff("MODERATOR"))))).toBe(403);
    expect(await statusOf(consoleHandler(ctx(["console", "flags", "set"], "POST", staff("MODERATOR"))))).toBe(403);
    expect(committed.filter((c) => !c.endsWith("findMany") && !c.endsWith("count"))).toEqual([]);
  });
  it("only OWNER can grant staff access", async () => {
    const body = JSON.stringify({ role: "ADMIN", staffRole: "SUPPORT", reason: "new hire" });
    expect(await statusOf(consoleHandler(ctx(["console", "users", "u1", "role"], "POST", staff("ADMIN"), body)))).toBe(403);
    // OWNER passes the permission check and then needs a step-up code (428), not a 403.
    expect(await statusOf(consoleHandler(ctx(["console", "users", "u1", "role"], "POST", staff("OWNER"), body)))).toBe(428);
    expect(committed).not.toContain("user.update");
  });
  it("delete and refund need a step-up code", async () => {
    expect(await statusOf(consoleHandler(ctx(["console", "users", "u1", "delete"], "POST", staff("ADMIN"))))).toBe(428);
    expect(await statusOf(consoleHandler(ctx(["console", "billing", "refund"], "POST", staff("ADMIN"))))).toBe(428);
  });
  it("an owner-tier actor can suspend (service-level path)", async () => {
    // findUnique returns role SUBSCRIBER by default; fake a staff target through setRole's actor check instead.
    await expect(setSuspended({ id: "me", username: "me", role: "ADMIN", staffRole: "OWNER" }, "u1", true, "x")).resolves.toEqual({ ok: true });
  });
});

describe("SEC-012 audit row in the same transaction", () => {
  const me = { id: "me", username: "me", role: "ADMIN" as const, staffRole: "OWNER" as const };
  it("commits mutation and audit together", async () => {
    await setSuspended(me, "u1", true, "spam");
    expect(committed).toEqual(expect.arrayContaining(["user.update", "session.deleteMany", "auditLog.create"]));
    committed.length = 0;
    await setPostRemoved(me, "p1", true, "nsfw");
    expect(committed).toEqual(expect.arrayContaining(["post.update", "auditLog.create"]));
  });
  it("a failed audit write rolls the mutation back", async () => {
    failOn = "auditLog.create";
    await expect(setRole(me, "u1", "CREATOR", "promo")).rejects.toThrow("boom");
    expect(committed).not.toContain("user.update");
  });
  it("a failed mutation leaves no audit row", async () => {
    failOn = "featureFlag.deleteMany";
    await expect(deleteFlag(me, "x")).rejects.toThrow("boom");
    expect(committed).not.toContain("auditLog.create");
  });
});

describe("sensitive data masking", () => {
  it("masks emails and IPs", () => {
    expect(maskEmail("jane.doe@example.com")).toBe("j••••••@e••••••.com");
    expect(maskEmail("a@b.co")).toBe("a•@b•.co");
    expect(maskIp("203.0.113.42")).toBe("203.0.•.•");
    expect(maskIp("2001:db8:1::5")).toBe("2001:db8:•");
    expect(maskIp(null)).toBe("");
  });
  it("user list returns masked emails", async () => {
    const r = await consoleHandler(ctx(["console", "users", "u1"], "GET", staff("SUPPORT")));
    const j = await r!.json();
    expect(j.user.email).not.toContain("jane.doe");
  });
});
