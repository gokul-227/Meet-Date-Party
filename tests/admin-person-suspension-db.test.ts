// DB integration: a suspended member's page in the staff console says why, since when and by whom, so the next staff
// member can decide on lifting it without digging through the audit log. Once lifted, the page shows nothing.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { setSuspended, userDetail } from "@/lib/admin/users";

const TAG = "psu" + Math.random().toString(36).slice(2, 8);
let mod: User, member: User;

describe("suspension on the person page", () => {
  beforeAll(async () => {
    const mk = (n: string, extra = {}) => db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: n, ageConfirmedAt: new Date(), ...extra } });
    mod = await mk("mod", { role: "ADMIN", staffRole: "MODERATOR" });
    member = await mk("m");
  });
  afterAll(async () => {
    const ids = [mod.id, member.id];
    await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it("is empty for an active member", async () => {
    expect((await userDetail(member.id)).suspension).toBeNull();
  });
  it("names the reason and the staff member while suspended, and the member's appeal", async () => {
    await setSuspended(mod, member.id, true, "Posts about another member every day.");
    await db.suspension.updateMany({ where: { userId: member.id, liftedAt: null }, data: { appeal: "I will stop.", appealedAt: new Date() } });
    const s = (await userDetail(member.id)).suspension;
    expect(s).toMatchObject({ reason: "Posts about another member every day.", by: mod.username, appeal: "I will stop." });
    expect(s?.since).toBeInstanceOf(Date);
  });
  it("is empty again after the suspension is lifted", async () => {
    await setSuspended(mod, member.id, false, "Agreed to keep apart.");
    expect((await userDetail(member.id)).suspension).toBeNull();
  });
});
