// DB integration (owner decision OD-1): an under-18 birth date locks dating for the account; only MODERATOR+ staff
// can lift it from the console, and the unlock is audited. Needs DATING_DATABASE_URL (skipped without it).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { liftDatingAgeLockFor, userDetail } from "@/lib/admin/users";
import { closeDatingPool } from "@/lib/account/dating";
import { can, consolePermission } from "@/lib/admin/permissions";

const url = process.env.DATING_DATABASE_URL;
const TAG = "agl" + Math.random().toString(36).slice(2, 8);
let mod: User, support: User, member: User;
let dating: pg.Pool;

describe.skipIf(!url)("dating under-18 lock in the console", () => {
  beforeAll(async () => {
    dating = new pg.Pool({ connectionString: url, max: 1 });
    const mk = (n: string, extra = {}) => db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: n, ageConfirmedAt: new Date(), ...extra } });
    mod = await mk("mod", { role: "ADMIN", staffRole: "MODERATOR" });
    support = await mk("sup", { role: "ADMIN", staffRole: "SUPPORT" });
    member = await mk("m");
    await dating.query("INSERT INTO age_gate_locks(fo_user_id) VALUES($1)", [member.id]);
  });
  afterAll(async () => {
    await dating.query("DELETE FROM age_gate_locks WHERE fo_user_id=$1", [member.id]);
    await dating.end();
    await closeDatingPool();
    const ids = [mod.id, support.id, member.id];
    await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it("is a moderator action; support staff cannot lift it", () => {
    expect(consolePermission("POST", "users", member.id, "dating-unlock")).toBe("users.suspend");
    expect(can(mod, "users.suspend")).toBe(true);
    expect(can(support, "users.suspend")).toBe(false);
  });
  it("shows the lock on the user page, lifts it once and writes an audit row", async () => {
    expect((await userDetail(member.id)).datingAgeLockedAt).toBeInstanceOf(Date);
    await liftDatingAgeLockFor(mod, member.id, "typo confirmed");
    expect((await dating.query("SELECT 1 FROM age_gate_locks WHERE fo_user_id=$1", [member.id])).rowCount).toBe(0);
    expect((await userDetail(member.id)).datingAgeLockedAt).toBeNull();
    expect(await db.auditLog.count({ where: { actorId: mod.id, action: "admin.user.dating-age-unlock", targetId: member.id } })).toBe(1);
    await expect(liftDatingAgeLockFor(mod, member.id)).rejects.toMatchObject({ status: 409 });
  });
});
