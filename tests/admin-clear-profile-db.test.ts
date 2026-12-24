// DB integration: moderators can clear an offensive profile (photo, name, bio) without suspending the account.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { clearProfile } from "@/lib/admin/users";
import { consolePermission, can } from "@/lib/admin/permissions";

const TAG = "clp" + Math.random().toString(36).slice(2, 8);
let mod: User, member: User, staff: User;

beforeAll(async () => {
  const mk = (n: string, extra = {}) => db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `Bad name ${n}`, ageConfirmedAt: new Date(), ...extra } });
  mod = await mk("mod", { role: "ADMIN", staffRole: "MODERATOR" });
  member = await mk("m");
  staff = await mk("s", { role: "ADMIN", staffRole: "ADMIN" });
  const avatar = await db.media.create({ data: { ownerId: member.id, key: `${TAG}.jpg`, mime: "image/jpeg", size: 1, purpose: "avatar", processingStatus: "READY" } });
  await db.user.update({ where: { id: member.id }, data: { avatarId: avatar.id } });
  await db.userProfile.create({ data: { userId: member.id, bio: "offensive bio", headline: "offensive headline" } });
});
afterAll(async () => {
  const ids = [mod.id, member.id, staff.id];
  await db.user.updateMany({ where: { id: { in: ids } }, data: { avatarId: null } });
  await db.media.deleteMany({ where: { ownerId: { in: ids } } });
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("clear profile", () => {
  it("is a moderator action routed to content.moderate", () => {
    expect(consolePermission("POST", "users", member.id, "clear-profile")).toBe("content.moderate");
    expect(can(mod, "content.moderate")).toBe(true);
  });
  it("removes photo and free text, keeps the account active and writes an audit row", async () => {
    await clearProfile(mod, member.id, "offensive photo");
    const u = await db.user.findUniqueOrThrow({ where: { id: member.id }, include: { profile: true } });
    expect(u.avatarId).toBeNull();
    expect(u.name).toBe(member.username);
    expect(u.profile?.bio).toBe("");
    expect(u.profile?.headline).toBe("");
    expect(u.suspended).toBe(false);
    expect(await db.auditLog.count({ where: { actorId: mod.id, action: "admin.user.clear-profile", targetId: member.id } })).toBe(1);
  });
  it("a moderator cannot clear a staff profile", async () => {
    await expect(clearProfile(mod, staff.id)).rejects.toMatchObject({ status: 403 });
  });
});
