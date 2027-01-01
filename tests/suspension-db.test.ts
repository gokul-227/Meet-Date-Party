// A suspended member proves their email, sees why, appeals once, and staff decide; any member can post.
import { afterAll, beforeAll, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { setSuspended } from "@/lib/admin/users";
import { HttpError } from "@/lib/security";
import { userForVerifiedEmail } from "@/lib/login-code";
import { appealSuspension, decidesAlone } from "@/lib/suspensions";
import { appealsHandler } from "@/lib/discovery/handlers/appeals";
import { exportUser } from "@/lib/account/deletion";

const live = !!process.env.DATABASE_URL;
const tag = "susp" + Date.now().toString(36);
const users: User[] = [];
const make = async (name: string, role: "SUBSCRIBER" | "ADMIN" = "SUBSCRIBER") => {
  const u = await db.user.create({
    data: { username: tag + name, name, email: `${tag}${name}@example.test`, role, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() },
  });
  users.push(u);
  return u;
};
const notice = async (u: User) => {
  const e = await userForVerifiedEmail(u.email).catch((x) => x);
  expect(e).toBeInstanceOf(HttpError);
  return e.details.suspension as { reason: string; appeal: string; note: string; token: string | null };
};
type Queue = { suspensions: { id: string; mine: boolean; reason: string; appeal: string }[] };
const review = async (user: User, data?: object) => {
  const url = new URL("http://localhost/api/appeals/review");
  const method = data ? ("POST" as const) : ("GET" as const);
  const req = new Request(url, { method, body: JSON.stringify(data) });
  return (await appealsHandler({ user, route: "appeals/review", method, url, req, path: ["appeals", "review"] }))!.json() as Promise<Queue>;
};
let owner: User, member: User;
beforeAll(async () => {
  if (!live) return;
  owner = await make("owner", "ADMIN");
  member = await make("member");
});
afterAll(async () => {
  if (!live) return;
  const ids = users.map((u) => u.id);
  await db.auditLog.deleteMany({ where: { OR: [{ targetId: { in: ids } }, { actorId: { in: ids } }] } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
});

it.runIf(live)("shows the reason, takes one appeal, and lifting it restores sign-in", async () => {
  await setSuspended(owner, member.id, true, "[bulk] Repeated spam links");
  const first = await notice(member);
  expect(first).toMatchObject({ reason: "Repeated spam links", appeal: "none" });
  await expect(appealSuspension("wrong", "I did not post these links")).rejects.toMatchObject({ status: 403 });
  await appealSuspension(first.token!, "I did not post these links");
  await expect(appealSuspension(first.token!, "Once more please")).rejects.toMatchObject({ status: 403 });
  expect(await notice(member)).toMatchObject({ appeal: "waiting", token: null });

  const second = await make("second", "ADMIN");
  expect(await decidesAlone(owner)).toBe(false);
  expect((await review(owner)).suspensions.some((s) => s.reason === "Repeated spam links")).toBe(false);
  const [row] = (await review(second)).suspensions.filter((s) => s.reason === "Repeated spam links");
  expect(row).toMatchObject({ mine: false, appeal: "I did not post these links" });
  await expect(review(owner, { suspensionId: row.id, decision: "LIFTED" })).rejects.toMatchObject({ status: 403 });
  await review(second, { suspensionId: row.id, decision: "LIFTED" });
  expect((await userForVerifiedEmail(member.email)).user.id).toBe(member.id);
});

it.runIf(live)("keeps a suspension with an answer, and an overdue appeal goes back to whoever decided", async () => {
  await setSuspended(owner, member.id, true, "Fake profile");
  await appealSuspension((await notice(member)).token!, "My profile is real, look again");
  await db.suspension.updateMany({ where: { userId: member.id, liftedAt: null }, data: { appealedAt: new Date(Date.now() - 8 * 86_400_000) } });
  const [row] = (await review(owner)).suspensions.filter((s) => s.reason === "Fake profile");
  expect(row.mine).toBe(true);
  await review(owner, { suspensionId: row.id, decision: "UPHELD", note: "The photos belong to someone else." });
  expect(await notice(member)).toMatchObject({ appeal: "upheld", note: "The photos belong to someone else.", token: null });
  const copy = (await exportUser(member.id)) as { suspensions: { reason: string }[] };
  expect(copy.suspensions.map((s) => s.reason)).toEqual(["Repeated spam links", "Fake profile"]);
});

it.runIf(live)("lets members suspended before reasons were kept appeal too", async () => {
  const old = await make("old");
  await db.user.update({ where: { id: old.id }, data: { suspended: true } });
  const n = await notice(old);
  expect(n).toMatchObject({ reason: "", appeal: "none" });
  expect(n.token).toBeTruthy();
});
