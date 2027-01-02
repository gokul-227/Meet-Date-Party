// DB integration: a support ticket shows staff which member wrote it and who took it, with contact details masked.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { createTicket, listTickets, updateTicket } from "@/lib/admin/support";

const TAG = "sup" + Math.random().toString(36).slice(2, 8);
let member: User, staff: User;

beforeAll(async () => {
  member = await db.user.create({ data: { email: `${TAG}_m@example.test`, username: `${TAG}_m`, name: "Kim Member", ageConfirmedAt: new Date() } });
  staff = await db.user.create({ data: { email: `${TAG}_s@example.test`, username: `${TAG}_s`, name: "Staff", role: "ADMIN", staffRole: "SUPPORT", ageConfirmedAt: new Date() } });
});
afterAll(async () => {
  await db.supportTicket.deleteMany({ where: { subject: { contains: TAG } } });
  await db.auditLog.deleteMany({ where: { actorId: staff.id } });
  await db.user.deleteMany({ where: { id: { in: [member.id, staff.id] } } });
  await db.$disconnect();
});

describe("support tickets", () => {
  it("names the member who wrote while signed in and the staff member who took it", async () => {
    const { id } = await createTicket({ name: "", email: member.email, subject: `City resets ${TAG}`, message: "The city jumps back after saving." }, member.id, "203.0.113.9");
    await createTicket({ name: "Guest", email: `${TAG}_g@example.test`, subject: `Guest question ${TAG}`, message: "Can I list my bar here please?" }, null, "");
    let list = await listTickets({ q: TAG });
    const mine = list.rows.find((r) => r.id === id)!;
    expect(mine.member).toEqual({ id: member.id, name: "Kim Member", username: member.username });
    expect(mine.assignee).toBeNull();
    expect(mine.email).not.toBe(member.email);
    expect(mine.ip).toBe("203.0.•.•");
    expect(list.rows.find((r) => r.subject.startsWith("Guest"))!.member).toBeNull();

    const taken = await updateTicket(staff, id, { note: "Looking", assignToMe: true, status: "PENDING" });
    expect(taken.assignee).toBe(staff.username);
    expect(taken.email).not.toBe(member.email);
    list = await listTickets({ q: TAG, status: "PENDING" });
    expect(list.rows.map((r) => r.id)).toEqual([id]);
  });
});
