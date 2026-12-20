// Integration test against the local DB: PPV purchase and tip flow through signed sandbox events.
// Creates rows with a unique prefix and removes them afterwards.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { sandboxCreatorEvent, processCreatorEvent, signCreatorEvent } from "@/lib/discovery/creator-payments";
import { canReadPpvOrTier } from "@/lib/discovery/creator-access";
import { dashboard } from "@/lib/queries";
import { creatorEarnings } from "@/lib/discovery/creator-earnings";

const P = `cxt${Date.now().toString(36)}`;
const ids: { users: string[]; post?: string; tier?: string } = { users: [] };
let ready = false;

beforeAll(async () => {
  process.env.PAYMENT_MODE = "sandbox";
  process.env.PAYMENT_WEBHOOK_SECRET ||= "local-test-secret-0123456789abcdef";
  try {
    await db.$queryRaw`SELECT 1`;
    ready = true;
  } catch (e) {
    console.warn("creator-db: database unavailable, skipping", (e as Error).message.slice(0, 200));
    return;
  }
  for (const n of ["c", "f"]) {
    const u = await db.user.create({
      data: { email: `${P}${n}@example.test`, username: `${P}${n}`, name: `${P} ${n}`, ageConfirmedAt: new Date(), role: n === "c" ? "CREATOR" : "SUBSCRIBER" },
    });
    ids.users.push(u.id);
  }
  const tier = await db.membershipTier.create({ data: { creatorId: ids.users[0], name: "Gold", priceCents: 1500 } });
  ids.tier = tier.id;
  const post = await db.post.create({ data: { authorId: ids.users[0], body: "secret", preview: "teaser", consentConfirmed: true, ppvPriceCents: 700, tierId: tier.id } });
  ids.post = post.id;
});

afterAll(async () => {
  if (!ready) return;
  const purchases = await db.postPurchase.findMany({ where: { userId: { in: ids.users } } });
  const tips = await db.tip.findMany({ where: { senderId: { in: ids.users } } });
  await db.auditLog.deleteMany({ where: { targetId: { in: [...purchases.map((p) => p.id), ...tips.map((t) => t.id)] } } });
  await db.postPurchase.deleteMany({ where: { userId: { in: ids.users } } });
  await db.tip.deleteMany({ where: { senderId: { in: ids.users } } });
  await db.payout.deleteMany({ where: { userId: { in: ids.users } } });
  await db.post.deleteMany({ where: { authorId: { in: ids.users } } });
  await db.membershipTier.deleteMany({ where: { creatorId: { in: ids.users } } });
  await db.notification.deleteMany({ where: { userId: { in: ids.users } } });
  await db.user.deleteMany({ where: { id: { in: ids.users } } });
  await db.$disconnect();
});

describe("PPV + tips against the database (sandbox)", () => {
  it("grants access only after a verified succeeded event, and rejects replays", async () => {
    if (!ready) return;
    const [creator, fan] = ids.users;
    const fanUser = { id: fan, role: "SUBSCRIBER" as const };
    expect(await canReadPpvOrTier(ids.post!, fanUser)).toBe(false);
    const purchase = await db.postPurchase.create({ data: { postId: ids.post!, userId: fan, amountCents: 700 } });
    expect(await canReadPpvOrTier(ids.post!, fanUser)).toBe(false); // PENDING grants nothing
    await expect(processCreatorEvent(signCreatorEvent({ id: crypto.randomUUID(), kind: "ppv", recordId: purchase.id, type: "payment.succeeded", timestamp: Date.now() }, "wrong-secret").raw, "0".repeat(64))).rejects.toMatchObject({ status: 401 });
    const r = await sandboxCreatorEvent("ppv", purchase.id, "payment.succeeded");
    expect(r.status).toBe("SUCCEEDED");
    expect(await canReadPpvOrTier(ids.post!, fanUser)).toBe(true);
    await expect(sandboxCreatorEvent("ppv", purchase.id, "payment.succeeded")).rejects.toMatchObject({ status: 409 });
    expect(await canReadPpvOrTier(ids.post!, { id: creator, role: "CREATOR" })).toBe(true);
  });
  it("the studio counts likes, comments and followers of the creator's own posts only", async () => {
    if (!ready) return;
    const [creator, fan] = ids.users;
    const other = await db.post.create({ data: { authorId: fan, body: "not theirs", preview: "", consentConfirmed: true } });
    await db.like.createMany({ data: [{ postId: ids.post!, userId: fan }, { postId: other.id, userId: creator }] });
    await db.comment.create({ data: { postId: ids.post!, authorId: fan, body: "nice" } });
    await db.follow.create({ data: { followerId: fan, followedId: creator } });
    const d = await dashboard((await db.user.findUnique({ where: { id: creator } }))!);
    expect(d).toMatchObject({ likeCount: 1, commentCount: 1, followerCount: 1 });
    expect(d.topPosts).toEqual([expect.objectContaining({ id: ids.post, likes: 1, comments: 1, saves: 0 })]);
  });
  it("tips succeed via event, notify the creator and count in earnings with the fee", async () => {
    if (!ready) return;
    const [creator, fan] = ids.users;
    const tip = await db.tip.create({ data: { senderId: fan, recipientId: creator, amountCents: 1000 } });
    await sandboxCreatorEvent("tip", tip.id, "payment.succeeded");
    expect((await db.tip.findUnique({ where: { id: tip.id } }))?.status).toBe("SUCCEEDED");
    expect(await db.notification.count({ where: { userId: creator, type: "tip" } })).toBe(1);
    const e = await creatorEarnings(creator);
    expect(e.grossCents).toBe(1700);
    expect(e.feeCents + e.netCents).toBe(1700);
  });
});
