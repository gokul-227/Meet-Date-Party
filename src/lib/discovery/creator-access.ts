// Creator content access rules for tier-gated and pay-per-view posts (phase 12, ADR-009).
//
// RULE (documented in docs/program/TRUST_AND_SAFETY.md and the creator-admin agent report):
//   1. The author and administrators can always read.
//   2. A post with neither tierId nor ppvPriceCents is not restricted by this helper (canRead() alone decides).
//   3. A tier-gated post (tierId set) is readable by a viewer whose subscription to the author is active
//      (status ACTIVE or CANCELED with currentPeriodEnd in the future) AND whose Subscription.priceCents is
//      greater than or equal to the tier's priceCents. Higher tiers therefore unlock every lower tier.
//   4. A pay-per-view post (ppvPriceCents set) is readable by a viewer holding a PostPurchase in status
//      SUCCEEDED for that post. PENDING, FAILED and REFUNDED purchases grant nothing.
//   5. When a post is both tier-gated and PPV, either a qualifying tier OR a successful purchase unlocks it.
// The helper is meant to be ANDed with canRead() in src/lib/security.ts (see docs/program/schema-requests.md).
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { activeSubscription } from "@/lib/security";

type Sub = { status: string; currentPeriodEnd: Date | null; priceCents: number } | null;

export function tierGrants(sub: Sub, tierPriceCents: number) {
  return !!sub && activeSubscription(sub) && sub.priceCents >= tierPriceCents;
}

export function decideAccess(input: {
  isOwnerOrAdmin: boolean;
  tierPriceCents: number | null; // null when the post is not tier-gated (or its tier was deleted)
  ppvPriceCents: number | null;
  subscription: Sub;
  purchaseStatus: string | null;
}) {
  if (input.isOwnerOrAdmin) return true;
  const gatedByTier = input.tierPriceCents !== null;
  const gatedByPpv = input.ppvPriceCents !== null && input.ppvPriceCents > 0;
  if (!gatedByTier && !gatedByPpv) return true;
  if (gatedByPpv && input.purchaseStatus === "SUCCEEDED") return true;
  if (gatedByTier && tierGrants(input.subscription, input.tierPriceCents!)) return true;
  return false;
}

export async function canReadPpvOrTier(postId: string, user: Pick<User, "id" | "role"> | null) {
  const post = await db.post.findUnique({
    where: { id: postId },
    select: {
      authorId: true,
      ppvPriceCents: true,
      tier: { select: { priceCents: true } },
      community: { select: { visibility: true, removed: true, members: { where: { userId: user?.id ?? "" }, select: { status: true } } } },
    },
  });
  if (!post) return false;
  const isOwnerOrAdmin = !!user && (user.id === post.authorId || user.role === "ADMIN");
  // Community posts are stored as PUBLIC; the community decides who may read them.
  if (post.community && !isOwnerOrAdmin) {
    const status = post.community.members[0]?.status;
    if (post.community.removed || status === "BANNED" || (post.community.visibility !== "PUBLIC" && status !== "ACTIVE")) return false;
  }
  const tierPriceCents = post.tier?.priceCents ?? null;
  if (isOwnerOrAdmin || (tierPriceCents === null && !post.ppvPriceCents)) return true;
  if (!user) return false;
  const [subscription, purchase] = await Promise.all([
    tierPriceCents === null
      ? null
      : db.subscription.findUnique({
          where: { subscriberId_creatorId: { subscriberId: user.id, creatorId: post.authorId } },
          select: { status: true, currentPeriodEnd: true, priceCents: true },
        }),
    post.ppvPriceCents
      ? db.postPurchase.findUnique({ where: { postId_userId: { postId, userId: user.id } }, select: { status: true } })
      : null,
  ]);
  return decideAccess({
    isOwnerOrAdmin,
    tierPriceCents,
    ppvPriceCents: post.ppvPriceCents,
    subscription,
    purchaseStatus: purchase?.status ?? null,
  });
}

/** The caller filters authors, publication and community visibility in the query. */
export function listedPostAccess(
  post: {authorId: string; visibility: string; tier: {priceCents: number} | null; ppvPriceCents: number | null},
  viewer: Pick<User,"id"|"role"> | null, subscription: Sub, purchaseStatus: string | null,
) {
  const isOwnerOrAdmin = viewer?.id === post.authorId || viewer?.role === "ADMIN";
  if (!isOwnerOrAdmin && post.visibility !== "PUBLIC" && !activeSubscription(subscription)) return false;
  return decideAccess({isOwnerOrAdmin, tierPriceCents: post.tier?.priceCents ?? null, ppvPriceCents: post.ppvPriceCents, subscription, purchaseStatus});
}
