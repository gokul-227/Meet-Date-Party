import { describe, it, expect, vi, beforeEach } from "vitest";

// A db whose every property is a vi.fn, so the guard tests can assert "never touched" and audit tests can assert writes.
const calls: string[] = [];
const fns: Record<string, Record<string, ReturnType<typeof vi.fn>>> = {};
const model = (name: string) =>
  new Proxy({}, { get: (_t, op: string) => ((fns[name] ??= {})[op] ??= vi.fn(async () => { calls.push(`${name}.${op}`); return null; })) });
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, name: string) => (name === "$transaction" ? vi.fn(async (x: unknown) => (Array.isArray(x) ? Promise.all(x) : (x as (tx: unknown) => unknown)(dbProxy()))) : model(name)) }),
}));
const fn = (name: string, op: string) => (model(name) as Record<string, ReturnType<typeof vi.fn>>)[op];
const dbProxy = () => new Proxy({}, { get: (_t, name: string) => model(name) });
vi.mock("@/lib/slack", () => ({ notifySecurity: vi.fn(), notifyPayment: vi.fn(), notifyModeration: vi.fn() }));

import type { User } from "@prisma/client";
import { consoleHandler, CONSOLE_MODULES } from "@/lib/admin/handler";
import { requireStaff, writeAudit } from "@/lib/admin/core";
import { setSuspended, setRole, deleteUser } from "@/lib/admin/users";
import { upsertFlag, createAnnouncement } from "@/lib/admin/platform";
import { HttpError } from "@/lib/security";
import type { Ctx } from "@/lib/discovery/http";

const user = (role: User["role"], suspended = false) => ({ id: "me", username: "me", role, suspended, emailVerifiedAt: new Date() }) as User;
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
beforeEach(() => {
  calls.length = 0;
  for (const m of Object.values(fns)) for (const f of Object.values(m)) f.mockClear();
});

describe("admin console guard", () => {
  const routes = [...CONSOLE_MODULES.map((m) => ["console", m]), ["console", "users", "x", "suspend"], ["console", "users", "x", "delete"], ["console", "billing", "refund"], ["console", "flags", "set"], ["console", "nope"]];
  for (const r of routes)
    for (const method of ["GET", "POST"] as const)
      it(`${method} ${r.join("/")}: 401 anonymous, 403 non-admin and suspended admin, no db access`, async () => {
        expect(await statusOf(consoleHandler(ctx(r, method, null)))).toBe(401);
        expect(await statusOf(consoleHandler(ctx(r, method, user("SUBSCRIBER"))))).toBe(403);
        expect(await statusOf(consoleHandler(ctx(r, method, user("CREATOR"))))).toBe(403);
        expect(await statusOf(consoleHandler(ctx(r, method, user("ADMIN", true))))).toBe(403);
        expect(calls).toEqual([]);
      });
  it("ignores other prefixes", async () => {
    expect(await consoleHandler(ctx(["events"], "GET", user("ADMIN")))).toBeNull();
  });
  it("requireStaff passes an active admin", () => {
    expect(requireStaff(user("ADMIN")).role).toBe("ADMIN");
  });
  it("rejects invalid input with zod before writing", async () => {
    const s = await statusOf(consoleHandler(ctx(["console", "flags", "set"], "POST", user("ADMIN"))));
    expect(s).not.toBe(200);
    expect(calls.filter((c) => c.startsWith("auditLog"))).toEqual([]);
  });
});

describe("admin mutations write audit rows", () => {
  const me = { id: "me", username: "me", role: "ADMIN" as const };
  it("writeAudit records actor, action, target and channel", async () => {
    await writeAudit(me, "admin.test", "t1", "why", "slack");
    expect(fn("auditLog", "create")).toHaveBeenCalledWith({ data: { actorId: "me", action: "admin.test", targetId: "t1", detail: "[slack] why" } });
  });
  it("suspend revokes sessions and audits", async () => {
    fn("user", "findUnique").mockResolvedValueOnce({ id: "u2", username: "bob", role: "SUBSCRIBER", suspended: false });
    await setSuspended(me, "u2", true, "spam");
    expect(fn("session", "deleteMany")).toHaveBeenCalledWith({ where: { userId: "u2" } });
    expect(fn("auditLog", "create").mock.calls[0][0].data).toMatchObject({ actorId: "me", action: "admin.user.suspend", targetId: "u2" });
  });
  it("refuses actions on your own account without writing", async () => {
    expect(await statusOf(setRole(me, "me", "SUBSCRIBER"))).toBe(400);
    expect(fn("auditLog", "create")).not.toHaveBeenCalled();
  });
  it("refuses to delete an admin", async () => {
    fn("user", "findUnique").mockResolvedValueOnce({ id: "u3", username: "adm", role: "ADMIN", suspended: false });
    expect(await statusOf(deleteUser(me, "u3"))).toBe(409);
    expect(fn("auditLog", "create")).not.toHaveBeenCalled();
  });
  it("feature flag change audits", async () => {
    await upsertFlag(me, { key: "x.y", enabled: true });
    expect(fn("auditLog", "create").mock.calls[0][0].data).toMatchObject({ action: "admin.flag.create", targetId: "x.y" });
  });
  it("announcement audits", async () => {
    await createAnnouncement(me, "Maintenance tonight");
    expect(fn("auditLog", "create").mock.calls[0][0].data).toMatchObject({ action: "admin.announcement.create" });
  });
});
