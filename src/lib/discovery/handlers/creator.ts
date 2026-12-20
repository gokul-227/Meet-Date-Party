// Creator monetization API (phase 12, ADR-009: sandbox only). Owned by the creator-admin agent.
// Prefixes: tiers, tips, ppv, and only creator/tiers*, creator/earnings-v2*, creator/analytics-v2 (everything else
// under creator/* returns null so the legacy dispatcher keeps serving it).
import { z } from "zod";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { assert, audit, canRead, canViewProfile, rateLimit, activeSubscription, requireProductionCreatorApproval } from "@/lib/security";
import { assertCheckoutOpen, assertSelfConfirmAllowed, sandboxEvent, selfConfirmAllowed } from "@/lib/payments";
import { type Ctx, type Handler, ok, body, signedIn, idSchema, q } from "../http";
import { listedPostAccess, tierGrants } from "../creator-access";
import { sandboxCreatorEvent } from "../creator-payments";
import { creatorEarnings, availableForPayout, minPayoutCents, MIN_PAYOUT_CENTS } from "../creator-earnings";
import { screenText, blockedTerms } from "../admin-moderation";
import { adultOptIn, assertNotMonetizable, displayPreview, explicitPostWhere, explicitVisible, isExplicit } from "../adult-content";

const isCreator = (u: User) => u.role === "CREATOR" || u.role === "ADMIN";
function creatorUser(ctx: Ctx) {
  const u = signedIn(ctx);
  assert(isCreator(u), 403, "Creator access required.");
  return u;
}
function verified(ctx: Ctx) {
  const u = signedIn(ctx);
  assert(u.emailVerifiedAt, 403, "Verify your email address first.");
  return u;
}
const cents = z.number().int().min(100).max(100000); // 1.00 to 1000.00
const tierInput = z.object({
  name: z.string().trim().min(2).max(60),
  priceCents: cents,
  benefits: z.string().trim().max(1000).default(""),
  position: z.number().int().min(0).max(50).default(0),
});

async function blocked(a: string, b: string) {
  const row = await db.userBlock.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  });
  return !!row;
}

async function findCreator(username: string, viewer: User | null) {
  const c = await db.user.findFirst({
    where: { username, suspended: false, role: { in: ["CREATOR", "ADMIN"] } },
    select: { id: true, username: true, name: true },
  });
  assert(c && (await canViewProfile(c.id, viewer)), 404, "Creator not found.");
  if (viewer && viewer.id !== c.id) assert(!(await blocked(viewer.id, c.id)), 404, "Creator not found.");
  return c;
}

async function tiersRoutes(ctx: Ctx) {
  const [, a, b] = ctx.path;
  if (ctx.method === "GET" && !a) {
    const username = q(ctx, "creator", 40);
    assert(username, 400, "Choose a creator.");
    const c = await findCreator(username, ctx.user);
    const [tiers, sub, explicitPost] = await Promise.all([
      db.membershipTier.findMany({ where: { creatorId: c.id, active: true }, orderBy: [{ position: "asc" }, { priceCents: "asc" }] }),
      ctx.user
        ? db.subscription.findUnique({ where: { subscriberId_creatorId: { subscriberId: ctx.user.id, creatorId: c.id } } })
        : null,
      db.post.findFirst({ where: { authorId: c.id, ...explicitPostWhere() }, select: { id: true } }),
    ]);
    return ok({
      creator: c,
      // SEC-004: false for creators with any 18+ post. Only hides the tip form; POST /tips still rejects them.
      sandboxCheckout: selfConfirmAllowed(),
      tipsAllowed: selfConfirmAllowed() && !explicitPost,
      // False while nobody can confirm a payment (production before a provider is connected): the page then says so.
      paymentsOpen: selfConfirmAllowed(),
      isOwner: ctx.user?.id === c.id,
      subscription: sub ? { status: sub.status, priceCents: sub.priceCents, currentPeriodEnd: sub.currentPeriodEnd, active: activeSubscription(sub) } : null,
      tiers: tiers.map((t) => ({ ...t, unlocked: tierGrants(sub, t.priceCents) })),
      mode: "sandbox",
    });
  }
  if (ctx.method !== "POST") return null;
  if (!a) {
    const u = creatorUser(ctx);
    const data = await body(ctx.req, tierInput);
    assert(screenText(`${data.name} ${data.benefits}`, await blockedTermsCached()).ok, 400, "Tier text contains blocked terms.");
    assert((await db.membershipTier.count({ where: { creatorId: u.id, active: true } })) < 10, 400, "You can have at most 10 active tiers.");
    const tier = await db.membershipTier.create({ data: { ...data, currency: "EUR", creatorId: u.id } });
    await audit(u.id, "tier.create", tier.id);
    return ok(tier, 201);
  }
  if (a === "assign") {
    const u = creatorUser(ctx);
    const data = await body(ctx.req, z.object({ postId: idSchema, tierId: idSchema.nullable() }));
    const post = await db.post.findFirst({ where: { id: data.postId, communityId: null, authorId: u.id } });
    assert(post, 404, "Post not found.");
    assertNotMonetizable(isExplicit(post), { tierId: data.tierId });
    if (data.tierId) assert(await db.membershipTier.findFirst({ where: { id: data.tierId, creatorId: u.id, active: true } }), 404, "Tier not found.");
    await db.post.update({ where: { id: post.id }, data: { tierId: data.tierId } });
    await audit(u.id, "post.tier", post.id, data.tierId ?? "none");
    return ok({ ok: true });
  }
  if (a === "confirm") {
    const u = verified(ctx);
    const { transactionId } = await body(ctx.req, z.object({ transactionId: idSchema }));
    const payment = await db.paymentTransaction.findFirst({ where: { id: transactionId, userId: u.id } });
    assert(payment, 404, "Transaction not found.");
    if (payment.status !== "SUCCEEDED") await sandboxEvent(payment.id, "payment.succeeded");
    return ok({ ok: true, mode: "sandbox" });
  }
  // tiers/:id/(update|archive|checkout)
  const tier = await db.membershipTier.findUnique({ where: { id: a } });
  assert(tier, 404, "Tier not found.");
  if (b === "update" || b === "archive") {
    const u = creatorUser(ctx);
    assert(tier.creatorId === u.id, 404, "Tier not found.");
    if (b === "archive") {
      await db.membershipTier.update({ where: { id: tier.id }, data: { active: false } });
      await audit(u.id, "tier.archive", tier.id);
      return ok({ ok: true });
    }
    const data = await body(ctx.req, tierInput.partial());
    if (data.name || data.benefits)
      assert(screenText(`${data.name ?? ""} ${data.benefits ?? ""}`, await blockedTermsCached()).ok, 400, "Tier text contains blocked terms.");
    const updated = await db.membershipTier.update({ where: { id: tier.id }, data });
    await audit(u.id, "tier.update", tier.id);
    return ok(updated);
  }
  if (b === "checkout") {
    // Subscribe at this tier's price through the existing sandbox subscription flow (Subscription + PaymentTransaction).
    const u = verified(ctx);
    const { idempotencyKey } = await body(ctx.req, z.object({ idempotencyKey: z.string().uuid() }));
    assert(tier.active, 404, "Tier not found.");
    assert(tier.creatorId !== u.id, 400, "You cannot subscribe to yourself.");
    assert(await canViewProfile(tier.creatorId, u), 404, "Creator not found.");
    assert(!(await blocked(u.id, tier.creatorId)), 404, "Creator not found.");
    await requireProductionCreatorApproval(tier.creatorId);
    assertCheckoutOpen(tier.priceCents);
    await rateLimit(`checkout:${u.id}`, 20, 600);
    const result = await db.$transaction(
      async (tx) => {
        const old = await tx.paymentTransaction.findUnique({ where: { idempotencyKey } });
        if (old) {
          assert(old.userId === u.id, 409, "Checkout key already used.");
          return old;
        }
        const key = { subscriberId_creatorId: { subscriberId: u.id, creatorId: tier.creatorId } };
        const s = await tx.subscription.findUnique({ where: key });
        assert(!activeSubscription(s ?? null), 409, "You already have an active subscription. Tier changes apply after the current period ends.");
        if (s) await tx.paymentTransaction.updateMany({ where: { subscriptionId: s.id, status: "PENDING" }, data: { status: "FAILED" } });
        const sub = await tx.subscription.upsert({
          where: key,
          create: { subscriberId: u.id, creatorId: tier.creatorId, priceCents: tier.priceCents, currency: tier.currency },
          update: { status: "PENDING", priceCents: tier.priceCents, currency: tier.currency },
        });
        return tx.paymentTransaction.create({
          data: { userId: u.id, subscriptionId: sub.id, amountCents: tier.priceCents, currency: tier.currency, idempotencyKey },
        });
      },
      { isolationLevel: "Serializable" },
    );
    return ok({ transactionId: result.id, amountCents: result.amountCents, status: result.status, mode: "sandbox" });
  }
  return null;
}

async function ppvRoutes(ctx: Ctx) {
  const [, a, b] = ctx.path;
  if (ctx.method === "GET" && !a) {
    const username = q(ctx, "creator", 40);
    assert(username, 400, "Choose a creator.");
    const c = await findCreator(username, ctx.user);
    const posts = await db.post.findMany({
      where: { authorId: c.id, communityId: null, published: true, removed: false, OR: [{ ppvPriceCents: { gt: 0 } }, { tierId: { not: null } }] },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, authorId: true, visibility: true, preview: true, ppvPriceCents: true, createdAt: true, tier: { select: { id: true, name: true, priceCents: true } } },
    });
    const purchases = ctx.user
      ? await db.postPurchase.findMany({ where: { userId: ctx.user.id, postId: { in: posts.map((p) => p.id) } } })
      : [];
    const subscription = ctx.user ? await db.subscription.findUnique({
      where: { subscriberId_creatorId: { subscriberId: ctx.user.id, creatorId: c.id } },
    }) : null;
    const out = [];
    for (const p of posts)
      out.push({
        ...p,
        purchaseStatus: purchases.find((x) => x.postId === p.id)?.status ?? null,
        unlocked: listedPostAccess(p, ctx.user, subscription, purchases.find(x => x.postId === p.id)?.status ?? null),
      });
    return ok({ posts: out, mode: "sandbox" });
  }
  if (ctx.method === "GET" && a && !b) {
    const post = await db.post.findFirst({ where: { id: a, communityId: null, removed: false, published: true }, include: { tier: true } });
    assert(post && (await canViewProfile(post.authorId, ctx.user)), 404, "Post not found.");
    const ageGated = isExplicit(post) && !explicitVisible(post, ctx.user, adultOptIn(ctx.url));
    const unlocked = !ageGated && (await canRead(post.authorId, post.visibility, ctx.user, post.id));
    return ok({
      id: post.id,
      preview: displayPreview(post.preview),
      ageGated,
      ppvPriceCents: post.ppvPriceCents,
      tier: post.tier ? { id: post.tier.id, name: post.tier.name, priceCents: post.tier.priceCents } : null,
      unlocked,
      body: unlocked ? post.body : null,
    });
  }
  if (ctx.method !== "POST" || !a) return null;
  if (b === "price") {
    const u = creatorUser(ctx);
    const { priceCents } = await body(ctx.req, z.object({ priceCents: cents.nullable() }));
    const post = await db.post.findFirst({ where: { id: a, communityId: null, authorId: u.id } });
    assert(post, 404, "Post not found.");
    assertNotMonetizable(isExplicit(post), { ppvPriceCents: priceCents });
    await db.post.update({ where: { id: post.id }, data: { ppvPriceCents: priceCents } });
    await audit(u.id, "post.ppv", post.id, String(priceCents ?? "none"));
    return ok({ ok: true });
  }
  if (b === "purchase") {
    const u = verified(ctx);
    await rateLimit(`ppv:${u.id}`, 30, 600);
    const post = await db.post.findFirst({ where: { id: a, communityId: null, removed: false, published: true } });
    assert(post && post.ppvPriceCents && post.ppvPriceCents > 0, 404, "Post not found.");
    assertNotMonetizable(isExplicit(post), { ppvPriceCents: post.ppvPriceCents });
    assert(post.authorId !== u.id, 400, "You cannot buy your own post.");
    assert(await canViewProfile(post.authorId, u), 404, "Post not found.");
    assert(!(await blocked(u.id, post.authorId)), 404, "Post not found.");
    await requireProductionCreatorApproval(post.authorId);
    assertCheckoutOpen(post.ppvPriceCents);
    const existing = await db.postPurchase.findUnique({ where: { postId_userId: { postId: post.id, userId: u.id } } });
    if (existing?.status === "SUCCEEDED") return ok({ purchaseId: existing.id, status: existing.status, mode: "sandbox" });
    // FAILED or REFUNDED purchases restart as a new PENDING attempt at the current price.
    const purchase = existing
      ? await db.postPurchase.update({ where: { id: existing.id }, data: { status: "PENDING", amountCents: post.ppvPriceCents, currency: "EUR" } })
      : await db.postPurchase.create({ data: { postId: post.id, userId: u.id, amountCents: post.ppvPriceCents, currency: "EUR" } });
    return ok({ purchaseId: purchase.id, amountCents: purchase.amountCents, status: purchase.status, mode: "sandbox" }, 201);
  }
  if (b === "confirm") {
    const u = verified(ctx);
    const purchase = await db.postPurchase.findFirst({ where: { id: a, userId: u.id } });
    assert(purchase, 404, "Purchase not found.");
    if (purchase.status !== "SUCCEEDED") {
      assertSelfConfirmAllowed();
      await sandboxCreatorEvent("ppv", purchase.id, "payment.succeeded");
    }
    return ok({ ok: true, mode: "sandbox" });
  }
  return null;
}

async function tipsRoutes(ctx: Ctx) {
  const [, a, b] = ctx.path;
  if (ctx.method === "GET" && !a) {
    const u = signedIn(ctx);
    const [sent, received] = await Promise.all([
      db.tip.findMany({ where: { senderId: u.id }, orderBy: { createdAt: "desc" }, take: 50, include: { recipient: { select: { username: true, name: true } } } }),
      db.tip.findMany({ where: { recipientId: u.id, status: "SUCCEEDED" }, orderBy: { createdAt: "desc" }, take: 50, include: { sender: { select: { username: true, name: true } } } }),
    ]);
    return ok({ sent, received, mode: "sandbox" });
  }
  if (ctx.method !== "POST") return null;
  if (!a) {
    const u = verified(ctx);
    await rateLimit(`tip:${u.id}`, 20, 600);
    const data = await body(ctx.req, z.object({ username: z.string().min(3).max(30), amountCents: cents, note: z.string().trim().max(280).default("") }));
    const c = await findCreator(data.username, u);
    assert(c.id !== u.id, 400, "You cannot tip yourself.");
    // SEC-004 (owner decision 2026-12-06): creators who publish 18+ content cannot receive tips at all.
    assert(
      !(await db.post.findFirst({ where: { authorId: c.id, ...explicitPostWhere() }, select: { id: true } })),
      400,
      "Tips are not available for creators who publish 18+ content.",
    );
    assert(screenText(data.note, await blockedTermsCached()).ok, 400, "Your note contains blocked terms.");
    await requireProductionCreatorApproval(c.id);
    assertCheckoutOpen(data.amountCents);
    const tip = await db.tip.create({ data: { senderId: u.id, recipientId: c.id, amountCents: data.amountCents, currency: "EUR", note: data.note } });
    return ok({ tipId: tip.id, amountCents: tip.amountCents, status: tip.status, mode: "sandbox" }, 201);
  }
  if (b === "confirm") {
    const u = verified(ctx);
    const tip = await db.tip.findFirst({ where: { id: a, senderId: u.id } });
    assert(tip, 404, "Tip not found.");
    if (tip.status !== "SUCCEEDED") {
      assertSelfConfirmAllowed();
      await sandboxCreatorEvent("tip", tip.id, "payment.succeeded");
    }
    return ok({ ok: true, mode: "sandbox" });
  }
  return null;
}

async function creatorRoutes(ctx: Ctx) {
  const [, a, b] = ctx.path;
  if (a === "tiers" && ctx.method === "GET" && !b) {
    const u = creatorUser(ctx);
    const tiers = await db.membershipTier.findMany({
      where: { creatorId: u.id },
      orderBy: [{ active: "desc" }, { position: "asc" }, { priceCents: "asc" }],
      include: { _count: { select: { posts: true } } },
    });
    const posts = await db.post.findMany({
      where: { authorId: u.id, removed: false, communityId: null },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, preview: true, tierId: true, ppvPriceCents: true, createdAt: true },
    });
    return ok({ tiers, posts });
  }
  if (a === "earnings-v2") {
    const u = creatorUser(ctx);
    if (ctx.method === "GET" && !b) return ok(await creatorEarnings(u.id));
    if (ctx.method === "POST" && b === "payout") {
      const { amountCents } = await body(ctx.req, z.object({ amountCents: z.number().int().min(MIN_PAYOUT_CENTS).max(10_000_000) }));
      const least = await minPayoutCents();
      assert(amountCents >= least, 400, `The smallest payout is €${(least / 100).toFixed(2)}.`);
      await rateLimit(`payout:${u.id}`, 5, 3600);
      const result = await db.$transaction(
        async (tx) => {
          const e = await creatorEarnings(u.id);
          const payouts = await tx.payout.findMany({ where: { userId: u.id } });
          const available = availableForPayout(e.netCents, payouts);
          assert(amountCents <= available, 400, "Amount exceeds your available balance.");
          return tx.payout.create({ data: { userId: u.id, amountCents, currency: "EUR" } });
        },
        { isolationLevel: "Serializable" },
      );
      await audit(u.id, "payout.request", result.id, String(amountCents));
      return ok(result, 201);
    }
  }
  if (a === "analytics-v2" && ctx.method === "GET" && !b) {
    const u = creatorUser(ctx);
    const since = new Date(Date.now() - 180 * 86400000);
    const [byMonth, activeSubscribers, earnings, posts] = await Promise.all([
      db.$queryRaw<{ month: string; count: number }[]>`
        SELECT to_char("createdAt", 'YYYY-MM') AS month, count(*)::int AS count
        FROM "Subscription" WHERE "creatorId" = ${u.id} AND "createdAt" >= ${since}
        GROUP BY 1 ORDER BY 1`,
      db.subscription.count({ where: { creatorId: u.id, status: { in: ["ACTIVE", "CANCELED"] }, currentPeriodEnd: { gt: new Date() } } }),
      creatorEarnings(u.id),
      db.post.findMany({
        where: { authorId: u.id, removed: false, communityId: null },
        orderBy: { likes: { _count: "desc" } },
        take: 10,
        select: { id: true, preview: true, createdAt: true, _count: { select: { likes: true, comments: true } } },
      }),
    ]);
    return ok({
      newSubscribersByMonth: byMonth,
      activeSubscribers,
      revenueBySource: earnings.byMonth.reduce(
        (t, m) => ({ subscriptionsCents: t.subscriptionsCents + m.subscriptionsCents, ppvCents: t.ppvCents + m.ppvCents, tipsCents: t.tipsCents + m.tipsCents }),
        { subscriptionsCents: 0, ppvCents: 0, tipsCents: 0 },
      ),
      topPosts: posts.map((p) => ({ id: p.id, preview: p.preview, createdAt: p.createdAt, reactions: p._count.likes, comments: p._count.comments })),
    });
  }
  return null;
}

let termsCache: { at: number; terms: string[] } | null = null;
async function blockedTermsCached() {
  if (termsCache && Date.now() - termsCache.at < 60000) return termsCache.terms;
  termsCache = { at: Date.now(), terms: await blockedTerms() };
  return termsCache.terms;
}

export const creatorHandler: Handler = async (ctx) => {
  switch (ctx.path[0]) {
    case "tiers":
      return tiersRoutes(ctx);
    case "ppv":
      return ppvRoutes(ctx);
    case "tips":
      return tipsRoutes(ctx);
    case "creator":
      if (!["tiers", "earnings-v2", "analytics-v2"].includes(ctx.path[1] ?? "")) return null;
      return creatorRoutes(ctx);
  }
  return null;
};
