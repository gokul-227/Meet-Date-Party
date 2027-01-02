// DB integration: staff decide a creator's payout request and the creator is told the outcome, with the reason
// when it is not approved. No money moves while billing is off.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { adminHandler } from "@/lib/discovery/handlers/admin";

const TAG = "pay" + Math.random().toString(36).slice(2, 8);
let staff: User, creator: User;
const decide = (id: string, action: string, note: string) => {
  const url = `http://localhost/api/admin-v2/payouts/${id}/${action}`;
  return adminHandler({ req: new Request(url, { method: "POST", body: JSON.stringify({ note }) }), method: "POST", path: ["admin-v2", "payouts", id, action], route: "admin-v2", url, user: staff, staffVerified: true } as never);
};

beforeAll(async () => {
  staff = await db.user.create({ data: { email: `${TAG}s@example.test`, username: `${TAG}s`, name: "Staff", role: "ADMIN", staffRole: "ADMIN", ageConfirmedAt: new Date() } });
  creator = await db.user.create({ data: { email: `${TAG}c@example.test`, username: `${TAG}c`, name: "Creator", role: "CREATOR", ageConfirmedAt: new Date() } });
});
afterAll(async () => {
  await db.notification.deleteMany({ where: { userId: creator.id } });
  await db.payout.deleteMany({ where: { userId: creator.id } });
  await db.auditLog.deleteMany({ where: { actorId: staff.id } });
  await db.user.deleteMany({ where: { id: { in: [staff.id, creator.id] } } });
  await db.$disconnect();
});

describe("payout decisions", () => {
  it("tells the creator the amount, and the reason when not approved", async () => {
    const a = await db.payout.create({ data: { userId: creator.id, amountCents: 1250, currency: "EUR" } });
    const b = await db.payout.create({ data: { userId: creator.id, amountCents: 4000, currency: "EUR" } });
    expect((await decide(a.id, "approve", "Earnings checked."))!.status).toBe(200);
    expect((await decide(b.id, "reject", "Tips from one account look like a test; write to us."))!.status).toBe(200);
    const notes = (await db.notification.findMany({ where: { userId: creator.id }, orderBy: { createdAt: "asc" } })).map((n) => JSON.stringify(n));
    expect(notes[0]).toContain("€12.50 was approved");
    expect(notes[0]).not.toContain("sandbox");
    expect(notes[1]).toContain("€40.00 was not approved: Tips from one account look like a test");
    await expect(decide(a.id, "reject", "again")).rejects.toMatchObject({ status: 409 });
  });
});
