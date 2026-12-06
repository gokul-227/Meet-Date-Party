// DB-backed tests for self-service account deletion, cancel, export and purge (SEC-003, SEC-010, SEC-017).
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import type { User } from "@prisma/client";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
}));

import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { issueCode } from "@/lib/login-code";
import { requestDeletion, cancelDeletion, purgeUser, purgeDueAccounts, exportUser, GRACE_DAYS } from "@/lib/account/deletion";
import { deleteUser } from "@/lib/admin/users";
import { POST as cancelRoute } from "@/app/api/account/delete/cancel/route";

const TAG = "deltest" + Math.random().toString(36).slice(2, 8);
const ids: string[] = [];
const mk = async (n: string, extra = {}) => {
  const u = await db.user.create({
    data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `${TAG} ${n}`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date(), ...extra },
  });
  ids.push(u.id);
  return u;
};
const mediaRoot = path.join(process.cwd(), ".local", "media");
async function mkMedia(owner: User) {
  const key = `${TAG}-${Math.random().toString(36).slice(2)}.png`;
  await mkdir(mediaRoot, { recursive: true });
  await writeFile(path.join(mediaRoot, key), "x");
  return db.media.create({ data: { ownerId: owner.id, key, mime: "image/png", size: 1, purpose: "post" } });
}
const exists = (key: string) => access(path.join(mediaRoot, key)).then(() => true, () => false);
const origEnv = { ...process.env };

beforeAll(() => {
  process.env.MEDIA_DRIVER = "local";
  delete process.env.WORKOS_CLIENT_ID;
  delete process.env.WORKOS_API_KEY;
  process.env.AUTH_PROVIDER = "builtin";
  delete process.env.DATING_DATABASE_URL; // dating side is covered by the dating module's own tests
});
afterAll(async () => {
  process.env = origEnv;
  const where = { OR: [{ userId: { in: ids } }, { subscriberId: { in: ids } }, { creatorId: { in: ids } }] };
  await db.paymentTransaction.deleteMany({ where: { userId: { in: ids } } });
  await db.subscription.deleteMany({ where: { OR: where.OR.slice(1) } });
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
  await db.message.deleteMany({ where: { senderId: { in: ids } } });
  await db.conversation.deleteMany({ where: { pairKey: { startsWith: TAG } } });
  await db.post.deleteMany({ where: { authorId: { in: ids } } });
  await db.media.deleteMany({ where: { ownerId: { in: ids } } });
  await db.session.deleteMany({ where: { userId: { in: ids } } });
  await db.notification.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
});

describe("account deletion", () => {
  it("request hides the account, revokes sessions and schedules the purge in 30 days", async () => {
    const u = await mk("req");
    await db.session.create({ data: { tokenHash: `${TAG}-s1`, userId: u.id, expiresAt: new Date(Date.now() + 86400_000) } });
    const now = new Date();
    const { scheduledFor } = await requestDeletion(u.id, now);
    expect(scheduledFor.getTime() - now.getTime()).toBe(GRACE_DAYS * 86400_000);
    const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.suspended).toBe(true);
    expect(after.deletionRequestedAt).not.toBeNull();
    expect(await db.session.count({ where: { userId: u.id } })).toBe(0);
    // Idempotent: a second request keeps the original date.
    expect((await requestDeletion(u.id)).scheduledFor.getTime()).toBe(scheduledFor.getTime());
  });

  it("refuses admins", async () => {
    const a = await mk("adm", { role: "ADMIN", suspended: true }); // suspended: never picked up by other suites' notifyAdmins
    await expect(requestDeletion(a.id)).rejects.toBeInstanceOf(HttpError);
  });

  it("cancel restores the account during the grace period only", async () => {
    const u = await mk("cancel");
    await requestDeletion(u.id);
    expect(await cancelDeletion(u.id)).toBe(true);
    const back = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(back.suspended).toBe(false);
    expect(back.deletionRequestedAt).toBeNull();
    expect(await cancelDeletion(u.id)).toBe(false); // nothing pending
    await requestDeletion(u.id, new Date(Date.now() - (GRACE_DAYS + 1) * 86400_000));
    expect(await cancelDeletion(u.id)).toBe(false); // grace period over
  });

  it("cancel route verifies an email code, restores and signs in", async () => {
    const u = await mk("route");
    await requestDeletion(u.id);
    const { code } = await issueCode(u.email);
    const req = (body: unknown) =>
      new Request("http://localhost/api/account/delete/cancel", {
        method: "POST",
        headers: { "content-type": "application/json", origin: new URL(process.env.APP_URL ?? "http://localhost").origin },
        body: JSON.stringify(body),
      });
    const bad = await cancelRoute(req({ email: u.email, code: code === "000000" ? "111111" : "000000" }));
    expect(bad.status).toBe(400);
    const ok = await cancelRoute(req({ email: u.email, code }));
    expect(ok.status).toBe(200);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).suspended).toBe(false);
    expect(jar.get("fo_session")).toBeTruthy();
    expect(await db.session.count({ where: { userId: u.id } })).toBe(1);
  });

  it("restore never lifts an admin suspension (before the request or during the grace period)", async () => {
    const actor = await mk("susp-actor");
    const admin = { id: actor.id, username: actor.username, role: "ADMIN" as const };
    const { setSuspended } = await import("@/lib/admin/users");
    const u = await mk("susp");
    await requestDeletion(u.id);
    await setSuspended(admin, u.id, true, "spam"); // during the grace period
    expect(await cancelDeletion(u.id)).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).suspended).toBe(true);
    // Legacy admin action path only writes the audit row ("admin.suspend"): still respected.
    const v = await mk("susp2");
    await requestDeletion(v.id);
    await db.auditLog.create({ data: { actorId: actor.id, action: "admin.suspend", targetId: v.id } });
    expect(await cancelDeletion(v.id)).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: v.id } })).suspended).toBe(true);
    // Unsuspended during the grace period: still hidden while pending, restore brings it back.
    const w = await mk("susp3");
    await requestDeletion(w.id);
    await setSuspended(admin, w.id, true);
    await setSuspended(admin, w.id, false);
    expect((await db.user.findUniqueOrThrow({ where: { id: w.id } })).suspended).toBe(true);
    expect(await cancelDeletion(w.id)).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: w.id } })).suspended).toBe(false);
  });

  it("retries the dating purge when the dating DB was unreachable", async () => {
    const u = await mk("dretry");
    const { closeDatingPool } = await import("@/lib/account/dating");
    process.env.DATING_DATABASE_URL = "postgres://nobody:x@127.0.0.1:1/none"; // connection refused
    await closeDatingPool();
    await purgeUser(u.id);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).datingPurgePending).toBe(true);
    delete process.env.DATING_DATABASE_URL; // reachable again (here: not configured, nothing linked)
    await closeDatingPool();
    const r = await purgeDueAccounts();
    expect(r.datingRetried).toBeGreaterThanOrEqual(1);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).datingPurgePending).toBe(false);
  });

  it("export returns the user's own data", async () => {
    const u = await mk("exp");
    const m = await mkMedia(u);
    await db.post.create({ data: { authorId: u.id, body: `${TAG} hello`, preview: "hello", consentConfirmed: true, media: { create: { mediaId: m.id } } } });
    const data = await exportUser(u.id);
    expect(data.account.email).toBe(u.email);
    expect(data.posts.map((p) => p.body)).toContain(`${TAG} hello`);
    expect(data.media[0].url).toContain(`/api/media/${m.id}`);
    expect(data.dating).toBeNull();
  });

  it("purge deletes content and media objects, keeps anonymised financial records", async () => {
    const creator = await mk("creator", { role: "CREATOR" });
    const u = await mk("purge");
    const other = await mk("other");
    const m = await mkMedia(u);
    await db.post.create({ data: { authorId: u.id, body: "secret", preview: "s", consentConfirmed: true, media: { create: { mediaId: m.id } } } });
    const conv = await db.conversation.create({ data: { pairKey: `${TAG}-c`, participants: { create: [{ userId: u.id }, { userId: other.id }] } } });
    await db.message.create({ data: { conversationId: conv.id, senderId: u.id, body: "hi" } });
    const sub = await db.subscription.create({ data: { subscriberId: u.id, creatorId: creator.id, priceCents: 500, status: "ACTIVE", renew: true } });
    await db.paymentTransaction.create({ data: { userId: u.id, subscriptionId: sub.id, amountCents: 500, idempotencyKey: `${TAG}-pay` } });
    await requestDeletion(u.id, new Date(Date.now() - (GRACE_DAYS + 1) * 86400_000));

    const r = await purgeDueAccounts();
    expect(r.purged).toBeGreaterThanOrEqual(1);
    const gone = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(gone.deletedAt).not.toBeNull();
    expect(gone.email).not.toContain(TAG);
    expect(gone.name).toBe("Deleted user");
    expect(await db.post.count({ where: { authorId: u.id } })).toBe(0);
    // Messages stay for the other person, blanked and marked ("Message deleted").
    const msgs = await db.message.findMany({ where: { senderId: u.id } });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].body).toBe("");
    expect(msgs[0].deletedAt).not.toBeNull();
    expect(await db.media.count({ where: { ownerId: u.id } })).toBe(0);
    expect(await exists(m.key)).toBe(false);
    expect(await db.paymentTransaction.count({ where: { userId: u.id } })).toBe(1);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe("CANCELED");
    expect(await cancelDeletion(u.id)).toBe(false);
    expect((await purgeUser(u.id)).already).toBe(true);
  });

  it("admin delete reuses the purge and no longer 409s for users with payments (SEC-010)", async () => {
    // Actor only needs an existing row (audit FK); a real ADMIN row would race other suites' notifyAdmins.
    const actor = await mk("actor");
    const admin = { id: actor.id, username: actor.username, role: "ADMIN" as const };
    const creator = await mk("creator2", { role: "CREATOR" });
    const u = await mk("admindel");
    const sub = await db.subscription.create({ data: { subscriberId: u.id, creatorId: creator.id, priceCents: 500 } });
    await db.paymentTransaction.create({ data: { userId: u.id, subscriptionId: sub.id, amountCents: 500, idempotencyKey: `${TAG}-pay2` } });
    expect(await deleteUser(admin, u.id, "test")).toEqual({ ok: true });
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).deletedAt).not.toBeNull();
  });
});
