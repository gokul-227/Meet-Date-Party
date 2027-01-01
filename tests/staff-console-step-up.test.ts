// F054: opening the staff console needs a fresh step-up code on top of the sign-in; it lasts at most 12 hours.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  session: { findUnique: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  $queryRaw: vi.fn(async () => [{ count: 1 }]),
}));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "session-token" }) }) }));
vi.mock("@/lib/slack", () => ({ notifySecurity: vi.fn(), notifyPayment: vi.fn(), notifyModeration: vi.fn(), notify: vi.fn(), notifyReport: vi.fn() }));
const codes = vi.hoisted(() => ({ consumeCode: vi.fn(), issueCode: vi.fn(async () => ({ code: "123456", resendIn: 60 })), revokeCode: vi.fn() }));
vi.mock("@/lib/login-code", async (orig) => ({ ...(await orig<typeof import("@/lib/login-code")>()), ...codes }));
const mail = vi.hoisted(() => ({ sendLoginCode: vi.fn() }));
vi.mock("@/lib/mail", () => mail);

import type { User } from "@prisma/client";
import { consoleHandler } from "@/lib/admin/handler";
import { admin, type Ctx } from "@/lib/discovery/http";
import { HttpError, requireAdmin } from "@/lib/security";
import { STAFF_SESSION_HOURS, STAFF_VERIFY_MESSAGE, staffSessionFresh, staffStepUpRequired, staffVerificationFresh } from "@/lib/admin/staff-session";

const H = 3600_000;
const staff = { id: "s1", username: "s1", email: "staff@example.test", role: "ADMIN", staffRole: "OWNER", suspended: false, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } as User;
function ctx(path: string[], method: "GET" | "POST", staffVerified: boolean, body = "{}"): Ctx {
  const url = new URL("http://localhost/api/" + path.join("/"));
  return { req: new Request(url, { method, body: method === "POST" ? body : undefined }), method, path, route: path.join("/"), url, user: staff, staffVerified };
}
async function error(p: Promise<unknown> | (() => unknown)) {
  try {
    await (typeof p === "function" ? p() : p);
    return null;
  } catch (e) {
    return e instanceof HttpError ? { status: e.status, message: e.message } : e;
  }
}

beforeEach(() => {
  vi.stubEnv("ADMIN_STEP_UP", "on");
  for (const f of [db.session.findUnique, db.session.updateMany, db.auditLog.create, codes.consumeCode, mail.sendLoginCode]) f.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("staff console step-up window", () => {
  it("is fresh for less than 12 hours and never for a missing or future time", () => {
    const now = Date.now();
    expect(STAFF_SESSION_HOURS).toBeLessThanOrEqual(12);
    expect(staffVerificationFresh(new Date(now - 11.9 * H), now)).toBe(true);
    expect(staffVerificationFresh(new Date(now - 12 * H), now)).toBe(false);
    expect(staffVerificationFresh(null, now)).toBe(false);
    expect(staffVerificationFresh(new Date(now + H), now)).toBe(false);
  });

  it("cannot be switched off in production", () => {
    vi.stubEnv("ADMIN_STEP_UP", "off");
    vi.stubEnv("NODE_ENV", "production");
    expect(staffStepUpRequired()).toBe(true);
    vi.stubEnv("NODE_ENV", "development");
    expect(staffStepUpRequired()).toBe(false);
  });

  it("reads the confirmation from the current session", async () => {
    const future = new Date(Date.now() + H);
    db.session.findUnique.mockResolvedValueOnce({ expiresAt: future, staffVerifiedAt: new Date(Date.now() - H) });
    expect(await staffSessionFresh()).toBe(true);
    db.session.findUnique.mockResolvedValueOnce({ expiresAt: future, staffVerifiedAt: new Date(Date.now() - 13 * H) });
    expect(await staffSessionFresh()).toBe(false);
    db.session.findUnique.mockResolvedValueOnce({ expiresAt: future, staffVerifiedAt: null });
    expect(await staffSessionFresh()).toBe(false);
    db.session.findUnique.mockResolvedValueOnce({ expiresAt: new Date(Date.now() - 1), staffVerifiedAt: new Date() });
    expect(await staffSessionFresh()).toBe(false);
  });
});

describe("staff console API", () => {
  it("refuses every console screen until the session is confirmed", async () => {
    for (const path of [["console", "dashboard"], ["console", "users"], ["console", "me"]])
      expect(await error(consoleHandler(ctx(path, "GET", false)))).toEqual({ status: 403, message: STAFF_VERIFY_MESSAGE });
    expect(await error(consoleHandler(ctx(["console", "users", "u1", "suspend"], "POST", false, '{"reason":"spam spam"}')))).toEqual({ status: 403, message: STAFF_VERIFY_MESSAGE });
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("still lets an unconfirmed staff member ask for the code", async () => {
    const r = await consoleHandler(ctx(["console", "users", "step-up"], "POST", false));
    expect(r?.status).toBe(200);
    expect(mail.sendLoginCode).toHaveBeenCalledWith("staff@example.test", "123456", 10);
  });

  it("confirms the session with the emailed code for 12 hours and writes an audit row", async () => {
    db.session.updateMany.mockResolvedValue({ count: 1 });
    const r = await consoleHandler(ctx(["console", "session", "verify"], "POST", false, '{"code":"123456"}'));
    expect(r?.status).toBe(200);
    expect(codes.consumeCode).toHaveBeenCalledWith("stepup:staff@example.test", "123456");
    const update = db.session.updateMany.mock.calls[0][0];
    expect(update.data.staffVerifiedAt).toBeInstanceOf(Date);
    expect(update.where.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    const out = await r!.json();
    expect(out.hours).toBe(12);
    expect(new Date(out.until).getTime() - update.data.staffVerifiedAt.getTime()).toBe(12 * H);
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "staff.console.verified" }) }));
  });

  it("does not confirm the session when the code is wrong or malformed", async () => {
    codes.consumeCode.mockRejectedValueOnce(new HttpError(400, "That code is not valid."));
    expect((await error(consoleHandler(ctx(["console", "session", "verify"], "POST", false, '{"code":"000000"}'))) as { status: number }).status).toBe(400);
    expect((await error(consoleHandler(ctx(["console", "session", "verify"], "POST", false, '{"code":"12"}'))) as { name?: string })).toBeTruthy();
    expect(db.session.updateMany).not.toHaveBeenCalled();
  });

  it("the other staff-only APIs (admin-v2, listings, legacy routes) need the same confirmation", async () => {
    expect(await error(() => admin(ctx(["admin-v2", "overview"], "GET", false)))).toEqual({ status: 403, message: STAFF_VERIFY_MESSAGE });
    expect(admin(ctx(["admin-v2", "overview"], "GET", true)).id).toBe("s1");
    const future = new Date(Date.now() + H);
    db.session.findUnique.mockResolvedValue({ user: staff, expiresAt: future, staffVerifiedAt: null });
    expect(await error(requireAdmin())).toEqual({ status: 403, message: STAFF_VERIFY_MESSAGE });
    db.session.findUnique.mockResolvedValue({ user: staff, expiresAt: future, staffVerifiedAt: new Date() });
    expect((await requireAdmin()).id).toBe("s1");
  });

  it("the console page shows the confirmation screen before the console", () => {
    const page = readFileSync("src/app/[[...slug]]/page.tsx", "utf8");
    const gate = page.indexOf("if (!(await staffSessionFresh())) return <StaffVerify");
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThan(page.indexOf("return <AdminConsole"));
    expect(readFileSync("src/lib/discovery/dispatch.ts", "utf8")).toContain("staffVerified:");
  });
});
