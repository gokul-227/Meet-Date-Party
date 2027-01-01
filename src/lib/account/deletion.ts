// Self-service account deletion (SEC-003), shared purge routine (SEC-010) and retention sweep (SEC-017).
//
// Lifecycle:
//   request  -> deletionRequestedAt/deletionScheduledFor set, suspended=true (hides profile, posts, comments and
//               go-together presence everywhere that filters on `suspended`), every session revoked, renewing
//               subscriptions stopped, dating profile hidden.
//   cancel   -> during the grace period, signing in again with an email code at /account/restore restores the
//               account (dates cleared) and starts a new session. An admin suspension (before the request, or
//               issued during the grace period) is never lifted by a restore.
//   purge    -> after the grace period (worker, hourly) or at once (admin delete): personal data and media objects
//               are deleted; the User row is kept as an anonymised tombstone because payments, payouts, tips,
//               purchases, subscriptions and reports reference it (financial/legal records, anonymised).
import { eventPicturePath } from "@/lib/media/event-picture";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { deleteStoredObjects } from "@/lib/storage";
import { emailKey } from "@/lib/login-code";
import { exportDating, hideDatingProfile, markDatingDeleted } from "./dating";

export const GRACE_DAYS = 30;
const DAY = 86_400_000;

export function isPendingDeletion(u: { deletionRequestedAt: Date | null; deletedAt: Date | null }) {
  return !!u.deletionRequestedAt && !u.deletedAt;
}

export async function requestDeletion(userId: string, now = new Date()) {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u || u.deletedAt) throw new HttpError(404, "Account not found.");
  if (u.role === "ADMIN") throw new HttpError(409, "Administrators must be demoted by another admin before deleting their account.");
  if (u.deletionRequestedAt) return { scheduledFor: u.deletionScheduledFor! };
  const scheduledFor = new Date(now.getTime() + GRACE_DAYS * DAY);
  await db.$transaction([
    db.user.update({ where: { id: userId, role: u.role, deletedAt: null, deletionRequestedAt: null, suspended: u.suspended }, data: { deletionRequestedAt: now, deletionScheduledFor: scheduledFor, suspended: true, suspendedBeforeDeletion: u.suspended } }),
    db.calendarFeed.deleteMany({ where: { userId } }),
    db.session.deleteMany({ where: { userId } }),
    db.accountToken.deleteMany({ where: { userId } }),
    db.subscription.updateMany({ where: { subscriberId: userId, renew: true }, data: { renew: false } }),
    db.auditLog.create({ data: { actorId: userId, action: "account.delete.request", targetId: userId, detail: `purge after ${scheduledFor.toISOString()}` } }),
  ]);
  await hideDatingProfile(userId).catch((e) => console.error("account deletion: dating hide failed", (e as Error).message));
  return { scheduledFor };
}

/** Restores an account whose deletion is still pending. Returns false when there is nothing to cancel. */
export async function cancelDeletion(userId: string, now = new Date()) {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u || !isPendingDeletion(u)) return false;
  if (u.deletionScheduledFor && u.deletionScheduledFor <= now) return false; // purge is due; too late
  const stillSuspended = u.suspendedBeforeDeletion || (await adminSuspendedSince(userId, u.deletionRequestedAt!));
  await db.$transaction([
    db.user.update({ where: { id: userId, deletedAt: null, deletionRequestedAt: u.deletionRequestedAt, suspendedBeforeDeletion: u.suspendedBeforeDeletion }, data: { deletionRequestedAt: null, deletionScheduledFor: null, suspended: stillSuspended, suspendedBeforeDeletion: false } }),
    db.auditLog.create({ data: { actorId: userId, action: "account.delete.cancel", targetId: userId, detail: stillSuspended ? "admin suspension kept" : "" } }),
  ]);
  // Keep discovery paused. Only the member may opt back in from Dating settings.
  return true;
}

/** Admin console / Slack ("admin.user.*") and legacy admin action ("admin.*") suspension audit names. */
const SUSPEND = ["admin.user.suspend", "admin.suspend"];
const UNSUSPEND = ["admin.user.unsuspend", "admin.unsuspend"];
/** True when the latest admin (un)suspend decision since `since` was a suspension. */
export async function adminSuspendedSince(userId: string, since: Date) {
  const last = await db.auditLog.findFirst({
    where: { targetId: userId, action: { in: [...SUSPEND, ...UNSUSPEND] }, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    select: { action: true },
  });
  return !!last && SUSPEND.includes(last.action);
}

/**
 * Hard-deletes or anonymises everything the user owns. Idempotent. Kept (anonymised through the User row):
 * PaymentTransaction, Subscription, Payout, Tip (note cleared), PostPurchase, Report, AuditLog, posts other people
 * bought (body cleared, removed=true), and messages they sent (body blanked, deletedAt set: "Message deleted").
 * Events, organizers, venues claimed and communities stay, owned by the anonymous "Deleted user" tombstone.
 * Main-app subscriptions are not Stripe-backed (no provider id); dating Stripe subscriptions are cancelled by the
 * dating service's purge (modules/dating/src/server/purge.ts).
 */
export async function purgeUser(userId: string, opts: { actorId?: string | null; reason?: string; dueAt?: Date } = {}) {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u) throw new HttpError(404, "Account not found.");
  if (u.deletedAt) return { ok: true, already: true, mediaFailed: [] as string[] };
  if (opts.dueAt && (!isPendingDeletion(u) || !u.deletionScheduledFor || u.deletionScheduledFor > opts.dueAt))
    throw new HttpError(409, "The deletion request is no longer due.");
  const media = await db.media.findMany({ where: { ownerId: userId }, select: { id: true, key: true } });
  const mediaIds = media.map((m) => m.id);
  const purchased = (await db.postPurchase.findMany({ where: { post: { authorId: userId } }, select: { postId: true }, distinct: ["postId"] })).map((p) => p.postId);
  const short = userId.slice(-10);
  const steps: Prisma.PrismaPromise<unknown>[] = [
    db.session.deleteMany({ where: { userId } }),
    db.oAuthAccount.deleteMany({ where: { userId } }),
    db.accountToken.deleteMany({ where: { userId } }),
    db.slackIdentity.deleteMany({ where: { userId } }),
    db.loginCode.deleteMany({ where: { emailHash: emailKey(u.email) } }),
    // Content that references media first (Restrict FKs), then the media rows.
    db.message.updateMany({ where: { senderId: userId }, data: { body: "", mediaId: null, deletedAt: new Date() } }),
    db.message.updateMany({ where: { mediaId: { in: mediaIds } }, data: { mediaId: null } }),
    db.story.deleteMany({ where: { authorId: userId } }),
    db.story.updateMany({ where: { mediaId: { in: mediaIds } }, data: { mediaId: null } }),
    db.postMedia.deleteMany({ where: { OR: [{ mediaId: { in: mediaIds } }, { post: { authorId: userId } }] } }),
    db.post.updateMany({ where: { id: { in: purchased } }, data: { body: "", preview: "", removed: true, published: false } }),
    db.post.deleteMany({ where: { authorId: userId, id: { notIn: purchased } } }),
    db.comment.deleteMany({ where: { authorId: userId } }),
    db.like.deleteMany({ where: { userId } }),
    db.bookmark.deleteMany({ where: { userId } }),
    db.follow.deleteMany({ where: { OR: [{ followerId: userId }, { followedId: userId }] } }),
    db.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } }),
    db.notification.deleteMany({ where: { userId } }),
    db.storyView.deleteMany({ where: { userId } }),
    db.savedItem.deleteMany({ where: { userId } }),
    db.eventRsvp.deleteMany({ where: { userId } }),
    db.eventInvite.deleteMany({ where: { userId } }),
    db.inviteCode.deleteMany({ where: { userId } }),
    db.referral.deleteMany({ where: { OR: [{ referrerId: userId }, { referredId: userId }] } }),
    db.outingMember.deleteMany({ where: { userId } }),
    db.outing.deleteMany({ where: { hostId: userId } }),
    db.communityMember.deleteMany({ where: { userId } }),
    db.venueReview.deleteMany({ where: { userId } }),
    db.ageVerification.deleteMany({ where: { userId } }),
    db.suspension.deleteMany({ where: { userId } }),
    db.tip.updateMany({ where: { senderId: userId }, data: { note: "" } }),
    db.membershipTier.updateMany({ where: { creatorId: userId }, data: { active: false } }),
    db.subscription.updateMany({ where: { OR: [{ subscriberId: userId }, { creatorId: userId }], status: { in: ["ACTIVE", "PENDING"] } }, data: { status: "CANCELED", renew: false } }),
    db.userProfile.deleteMany({ where: { userId } }),
    db.creatorProfile.deleteMany({ where: { userId } }),
    db.subscriberProfile.deleteMany({ where: { userId } }),
    db.userSettings.deleteMany({ where: { userId } }),
    db.supportTicket.updateMany({ where: { userId }, data: { email: "deleted@deleted.invalid", name: "", ip: "" } }),
    db.user.update({
      where: { id: userId, role: u.role, deletedAt: null, deletionRequestedAt: u.deletionRequestedAt },
      data: {
        email: `deleted+${userId}@deleted.invalid`,
        username: `deleted_${short}`,
        name: "Deleted user",
        avatarId: null,
        emailVerifiedAt: null,
        suspended: true,
        deletedAt: new Date(),
        deletionScheduledFor: null,
        datingPurgePending: true,
      },
    }),
    db.event.updateMany({ where: { imageUrl: { in: mediaIds.map(eventPicturePath) } }, data: { imageUrl: "" } }),
    db.media.deleteMany({ where: { id: { in: mediaIds } } }),
    db.auditLog.create({ data: { actorId: opts.actorId ?? null, action: "account.purge", targetId: userId, detail: (opts.reason ?? "").slice(0, 500) } }),
  ];
  await db.$transaction(steps);
  // Objects are removed after the rows: a failed object delete leaves an orphan file, never a dangling row.
  const mediaFailed = await deleteStoredObjects(media.map((m) => m.key));
  if (mediaFailed.length) console.error("account purge: media objects not deleted", { userId, count: mediaFailed.length });
  await markDatingForPurge(userId);
  return { ok: true, already: false, mediaFailed };
}

/** Hands the dating side to the dating service's purge; on failure datingPurgePending stays true for a retry. */
async function markDatingForPurge(userId: string) {
  try {
    await markDatingDeleted(userId);
    await db.user.update({ where: { id: userId }, data: { datingPurgePending: false } });
    return true;
  } catch (e) {
    console.error("account purge: dating mark failed, will retry", { userId, error: (e as Error).message });
    return false;
  }
}

/** Worker entry point: purge every account whose grace period has ended, and retry failed dating purges. */
export async function purgeDueAccounts(now = new Date(), limit = 50) {
  const due = await db.user.findMany({
    where: { deletionScheduledFor: { lte: now }, deletedAt: null, deletionRequestedAt: { not: null } },
    select: { id: true },
    take: limit,
  });
  let purged = 0;
  for (const { id } of due) {
    try {
      await purgeUser(id, { reason: "grace period ended", dueAt: now });
      purged++;
    } catch (e) {
      console.error("account purge failed", { userId: id, error: (e as Error).message });
    }
  }
  const retry = await db.user.findMany({ where: { datingPurgePending: true, deletedAt: { not: null } }, select: { id: true }, take: limit });
  let datingRetried = 0;
  for (const { id } of retry) if (await markDatingForPurge(id)) datingRetried++;
  return { due: due.length, purged, datingRetried };
}

/** GDPR Art. 15/20 export: the user's own data as plain JSON. */
export async function exportUser(userId: string) {
  const where = { userId };
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true, email: true, username: true, name: true, role: true, emailVerifiedAt: true, ageConfirmedAt: true,
      avatarId: true, createdAt: true, updatedAt: true, deletionRequestedAt: true, deletionScheduledFor: true,
      creator: true, subscriber: true, settings: true, profile: true,
      oauthAccounts: { select: { provider: true, createdAt: true } },
    },
  });
  if (!user) throw new HttpError(404, "Account not found.");
  const [posts, comments, messages, events, rsvps, invites, outings, outingMemberships, communities, communityMemberships, follows, followers, likes, bookmarks, savedItems, stories, reviews, blocks, reports, subscriptions, audience, payments, payouts, purchases, tipsSent, tipsReceived, tiers, media, notifications, inviteCode, joinedViaInvite, joinedThrough, productEvents, suspensions] = await Promise.all([
    db.post.findMany({ where: { authorId: userId }, include: { media: { select: { mediaId: true, position: true } } }, orderBy: { createdAt: "asc" } }),
    db.comment.findMany({ where: { authorId: userId }, orderBy: { createdAt: "asc" } }),
    db.message.findMany({ where: { senderId: userId }, select: { id: true, conversationId: true, body: true, mediaId: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
    db.event.findMany({ where: { createdById: userId }, select: { id: true, slug: true, title: true, description: true, startsAt: true, status: true, createdAt: true } }),
    db.eventRsvp.findMany({ where, select: { eventId: true, status: true, showAttendance: true, lookingForCompany: true, checkedInAt: true, createdAt: true } }),
    db.eventInvite.findMany({ where }),
    db.outing.findMany({ where: { hostId: userId } }),
    db.outingMember.findMany({ where }),
    db.community.findMany({ where: { ownerId: userId }, select: { id: true, slug: true, name: true, createdAt: true } }),
    db.communityMember.findMany({ where }),
    db.follow.findMany({ where: { followerId: userId }, select: { followedId: true, createdAt: true } }),
    db.follow.count({ where: { followedId: userId } }),
    db.like.findMany({ where, select: { postId: true, createdAt: true } }),
    db.bookmark.findMany({ where, select: { postId: true, createdAt: true } }),
    db.savedItem.findMany({ where }),
    db.story.findMany({ where: { authorId: userId } }),
    db.venueReview.findMany({ where }),
    db.userBlock.findMany({ where: { blockerId: userId }, select: { blockedId: true, createdAt: true } }),
    db.report.findMany({ where: { reporterId: userId }, select: { appeal: { select: { reason: true, decision: true, createdAt: true, decidedAt: true } }, id: true, targetType: true, targetId: true, reason: true, status: true, createdAt: true } }),
    db.subscription.findMany({ where: { subscriberId: userId } }),
    db.subscription.findMany({ where: { creatorId: userId }, select: { id: true, status: true, priceCents: true, currency: true, createdAt: true } }),
    db.paymentTransaction.findMany({ where, select: { id: true, subscriptionId: true, provider: true, amountCents: true, currency: true, status: true, createdAt: true } }),
    db.payout.findMany({ where, select: { id: true, amountCents: true, currency: true, status: true, createdAt: true } }),
    db.postPurchase.findMany({ where }),
    db.tip.findMany({ where: { senderId: userId } }),
    db.tip.findMany({ where: { recipientId: userId }, select: { id: true, amountCents: true, currency: true, status: true, createdAt: true } }),
    db.membershipTier.findMany({ where: { creatorId: userId } }),
    db.media.findMany({ where: { ownerId: userId }, select: { id: true, mime: true, size: true, purpose: true, createdAt: true } }),
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, take: 500 }),
    db.inviteCode.findUnique({ where, select: { code: true, createdAt: true } }),
    db.referral.findMany({ where: { referrerId: userId }, select: { referredId: true, createdAt: true } }),
    db.referral.findUnique({ where: { referredId: userId }, select: { referrerId: true, createdAt: true } }),
    db.productEvent.findMany({ where, select: { name: true, props: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
    db.suspension.findMany({ where, select: { reason: true, createdAt: true, liftedAt: true, appeal: true, appealedAt: true, decision: true, decisionNote: true, decidedAt: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const base = process.env.APP_URL ?? "";
  return {
    exportedAt: new Date().toISOString(),
    format: "meet-date-party-export/1",
    note: "Media files are linked by URL; open them while signed in. Other people's messages are not included.",
    account: user,
    posts, comments, messagesSent: messages, eventsCreated: events, rsvps, invites, outingsHosted: outings,
    outingMemberships, communitiesOwned: communities, communityMemberships, following: follows, followerCount: followers,
    likes, bookmarks, savedItems, stories, venueReviews: reviews, blocks, reportsFiled: reports,
    subscriptions, subscribers: audience, payments, payouts, postPurchases: purchases, tipsSent, tipsReceived,
    membershipTiers: tiers,
    media: media.map((m) => ({ ...m, url: `${base}/api/media/${m.id}` })),
    notifications, suspensions,
    inviteLink: { own: inviteCode, joined: joinedViaInvite, invitedBy: joinedThrough },
    productEvents, // product analytics events (name, allow-listed labels, time); kept only as anonymous counts after deletion
    dating: await exportDating(userId).catch(() => ({ error: "Dating data is temporarily unavailable; try again later." })),
  };
}
