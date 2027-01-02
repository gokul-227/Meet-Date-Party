// DB integration: a configuration change can be undone back to the built-in default, and both steps are audited.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { adminHandler } from "@/lib/discovery/handlers/admin";

const KEY = "moderation.autoHideReportThreshold";
const TAG = "cfg" + Math.random().toString(36).slice(2, 8);
let staff: User;
let kept: { value: unknown } | null = null;
const call = (data: unknown) => {
  const url = "http://localhost/api/admin-v2/config";
  return adminHandler({ req: new Request(url, { method: "POST", body: JSON.stringify(data) }), method: "POST", path: ["admin-v2", "config"], route: "admin-v2", url, user: staff, staffVerified: true } as never);
};

beforeAll(async () => {
  staff = await db.user.create({ data: { email: `${TAG}@example.test`, username: TAG, name: "Staff", role: "ADMIN", staffRole: "ADMIN", ageConfirmedAt: new Date() } });
  kept = await db.platformSetting.findUnique({ where: { key: KEY } });
  await db.platformSetting.deleteMany({ where: { key: KEY } });
});
afterAll(async () => {
  await db.platformSetting.deleteMany({ where: { key: KEY } });
  if (kept) await db.platformSetting.create({ data: { key: KEY, value: kept.value as never } });
  await db.auditLog.deleteMany({ where: { actorId: staff.id } });
  await db.user.delete({ where: { id: staff.id } });
  await db.$disconnect();
});

describe("configuration undo", () => {
  it("sets a value, then resets it to the default", async () => {
    expect((await call({ key: KEY, value: 3 }))!.status).toBe(200);
    expect((await db.platformSetting.findUnique({ where: { key: KEY } }))?.value).toBe(3);
    expect((await call({ key: KEY, reset: true }))!.status).toBe(200);
    expect(await db.platformSetting.findUnique({ where: { key: KEY } })).toBeNull();
    const acts = (await db.auditLog.findMany({ where: { actorId: staff.id }, orderBy: { createdAt: "asc" } })).map((a) => a.action);
    expect(acts).toEqual(["admin.config.set", "admin.config.reset"]);
  });
  it("refuses to reset an unknown key", async () => {
    await expect(call({ key: "nope.key", reset: true })).rejects.toMatchObject({ status: 400 });
  });
});
