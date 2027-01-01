import { STAFF_VERIFY_MESSAGE, staffSessionFresh } from "@/lib/admin/staff-session";
import {
  createHash,
  randomBytes,
  timingSafeEqual,
  createHmac,
} from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import type { User } from "@prisma/client";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Extra fields for the JSON answer, next to `error`. */
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export function assert(
  value: unknown,
  status: number,
  message: string,
): asserts value {
  if (!value) throw new HttpError(status, message);
}
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  role: u.role,
  avatarId: u.avatarId,
  emailVerified: !!u.emailVerifiedAt,
});
/** Signed-in user even if their profile is incomplete (OAuth sign-up pending 18+/terms confirmation). */
export async function pendingViewer() {
  const value = (await cookies()).get("fo_session")?.value;
  if (!value) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hash(value) },
    include: { user: true },
  });
  return session && session.expiresAt > new Date() && !session.user.suspended && !session.user.deletedAt && !session.user.deletionRequestedAt
    ? session.user
    : null;
}
/** Usable account: users who have not confirmed 18+ and the terms are treated as signed out everywhere. */
export async function viewer() {
  const user = await pendingViewer();
  return user?.ageConfirmedAt ? user : null;
}
export async function requireUser() {
  const user = await viewer();
  assert(user, 401, "Please sign in to continue.");
  return user;
}
export async function requireCreator() {
  const user = await requireUser();
  assert(
    user.role === "CREATOR" || user.role === "ADMIN",
    403,
    "Creator access required.",
  );
  return user;
}
export async function requireAdmin() {
  const user = await requireUser();
  assert(user.role === "ADMIN", 403, "Administrator access required.");
  // Staff-only APIs need the same fresh step-up confirmation as the staff console (F054).
  assert(await staffSessionFresh(), 403, STAFF_VERIFY_MESSAGE);
  return user;
}
export async function verifiedUser() {
  const user = await requireUser();
  assert(user.emailVerifiedAt, 403, "Verify your email address first.");
  return user;
}
export async function createSession(userId: string) {
  const previous = (await cookies()).get("fo_session")?.value;
  if (previous)
    await db.session.deleteMany({ where: { tokenHash: hash(previous) } });
  const value = token();
  const expires = new Date(Date.now() + 7 * 86400000);
  await db.session.create({
    data: { tokenHash: hash(value), userId, expiresAt: expires },
  });
  (await cookies()).set("fo_session", value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}
export async function logout() {
  const jar = await cookies();
  const value = jar.get("fo_session")?.value;
  if (value) await db.session.deleteMany({ where: { tokenHash: hash(value) } });
  jar.delete("fo_session");
}
export function checkOrigin(req: Request) {
  assert(
    process.env.NODE_ENV !== "production" || process.env.APP_URL,
    503,
    "Configure the canonical application URL before production.",
  );
  const expected = new URL(process.env.APP_URL ?? req.url).origin;
  // The admin console is also served from ADMIN_HOST (admin.meet-date-party.com, src/proxy.ts).
  const adminHost = process.env.ADMIN_HOST || "admin.meet-date-party.com";
  // Same rule as the dating service: the staff host takes the app's scheme and port (none in production).
  const staff = new URL(expected);
  if (!adminHost.includes(":")) staff.hostname = adminHost;
  const adminOrigin = adminHost.includes(":") ? `${staff.protocol}//${adminHost}` : staff.origin;
  const origin = req.headers.get("origin");
  assert(
    origin === expected || origin === adminOrigin,
    403,
    "Invalid request origin.",
  );
  assert(
    !req.headers.get("sec-fetch-site") ||
      req.headers.get("sec-fetch-site") !== "cross-site",
    403,
    "Cross-site request denied.",
  );
}
/** Counts `cost` units (default 1) against `key` and throws 429 once more than `max` were used in the window. */
export async function rateLimit(key: string, max = 60, windowSeconds = 60, message = "Too many requests. Try again later.", cost = 1) {
  const now = new Date();
  const units = Math.max(1, Math.trunc(cost));
  const rows = await db.$queryRaw<
    Array<{ count: number }>
  >`INSERT INTO "RateLimit" ("key","count","expiresAt","updatedAt") VALUES (${key},${units},${new Date(now.getTime() + windowSeconds * 1000)},${now}) ON CONFLICT ("key") DO UPDATE SET "count" = CASE WHEN "RateLimit"."expiresAt" < ${now} THEN ${units} ELSE "RateLimit"."count" + ${units} END, "expiresAt" = CASE WHEN "RateLimit"."expiresAt" < ${now} THEN ${new Date(now.getTime() + windowSeconds * 1000)} ELSE "RateLimit"."expiresAt" END, "updatedAt"=${now} RETURNING "count"`;
  assert(rows[0].count <= max, 429, message);
}
export async function audit(
  actorId: string | null,
  action: string,
  targetId: string,
  detail = "",
) {
  await db.auditLog.create({ data: { actorId, action, targetId, detail } });
}
export function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}
export function verifySignature(
  payload: string,
  signature: string | null,
  secret: string,
) {
  if (!signature || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return timingSafeEqual(
    Buffer.from(sign(payload, secret), "hex"),
    Buffer.from(signature, "hex"),
  );
}
export function activeSubscription(
  s: { status: string; currentPeriodEnd: Date | null } | null,
) {
  return (
    !!s &&
    ["ACTIVE", "CANCELED"].includes(s.status) &&
    !!s.currentPeriodEnd &&
    s.currentPeriodEnd > new Date()
  );
}
/** True when either user has blocked the other (social app or dating). */
export async function isBlockedEitherWay(a: string, b: string) {
  return !!(await db.userBlock.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  }));
}
export async function canViewProfile(authorId: string, user: User | null) {
  if (user?.id === authorId || user?.role === "ADMIN") return true;
  const author = await db.user.findUnique({
    where: { id: authorId },
    include: { settings: true },
  });
  if (!author || author.suspended) return false;
  // Blocks apply both ways and across the social app and dating (dating blocks are mirrored into UserBlock).
  if (user && (await isBlockedEitherWay(user.id, authorId))) return false;
  if (!author.settings?.privateProfile) return true;
  if (!user) return false;
  return activeSubscription(
    await db.subscription.findUnique({
      where: {
        subscriberId_creatorId: { subscriberId: user.id, creatorId: authorId },
      },
    }),
  );
}
export async function canRead(
  authorId: string,
  visibility: string,
  user: User | null,
  postId?: string,
) {
  if (postId) {
    const { canReadPpvOrTier } = await import("@/lib/discovery/creator-access");
    if (!(await canReadPpvOrTier(postId, user))) return false;
  }
  if (!(await canViewProfile(authorId, user))) return false;
  if (
    user?.id === authorId ||
    user?.role === "ADMIN" ||
    visibility === "PUBLIC"
  )
    return true;
  if (!user) return false;
  return activeSubscription(
    await db.subscription.findUnique({
      where: {
        subscriberId_creatorId: { subscriberId: user.id, creatorId: authorId },
      },
    }),
  );
}
/** Admin toggle "Require manual creator approval" (PlatformSetting creator.requireManualApproval, default off). */
export async function manualCreatorApprovalRequired() {
  const s = await db.platformSetting.findUnique({ where: { key: "creator.requireManualApproval" } });
  return s?.value === true;
}
/**
 * Whether a creator may publish and monetize. With manual approval off (default) a creator who passed the
 * 18+ check is auto-approved unless an admin rejected them; with it on, an APPROVED verification is required.
 */
export function creatorApproved(
  creator: { verification: string } | null | undefined,
  user: { ageConfirmedAt: Date | null; suspended: boolean } | null | undefined,
  manual: boolean,
) {
  if (!creator || !user || user.suspended || !user.ageConfirmedAt) return false;
  if (creator.verification === "APPROVED") return true;
  return !manual && creator.verification !== "REJECTED";
}
/** 18+ posts stay closed in production until the safety work behind them is signed off. */
export function requireAdultContentOpen() {
  assert(
    process.env.NODE_ENV !== "production" || process.env.PRODUCTION_SAFETY_APPROVED === "true",
    503,
    "18+ posts are not available yet. Publish it without the 18+ mark.",
  );
}
/**
 * Production gate for creator publishing and monetization (owner decisions 2026-12-04 and 2026-12-05):
 * - Creators are auto-approved once they pass the 18+ check unless "Require manual creator approval" is on.
 * - 18+ (explicit) content stays blocked in production until PRODUCTION_SAFETY_APPROVED === "true"
 *   (age assurance, consent and moderation operations). Monetized 18+ is always refused by assertNotMonetizable.
 */
export async function requireProductionCreatorApproval(
  userId: string,
  opts: { adult?: boolean } = {},
) {
  if (process.env.NODE_ENV !== "production") return;
  if (opts.adult)
    assert(
      process.env.PRODUCTION_SAFETY_APPROVED === "true",
      503,
      "18+ creator content is not available yet. Publish it without the 18+ flag or wait for the launch of adult content.",
    );
  const creator = await db.creatorProfile.findUnique({
    where: { userId },
    include: { user: { select: { ageConfirmedAt: true, suspended: true } } },
  });
  assert(
    creatorApproved(creator, creator?.user, await manualCreatorApprovalRequired()),
    403,
    "Creator verification must be approved before publishing or monetizing in production.",
  );
}

/**
 * Hourly budget for reads that list other members (people search, networking directory, Go Together people), so one
 * account cannot scrape every opted-in profile. Returns false once the budget is spent.
 */
export const PEOPLE_READS_PER_HOUR = 300;
export async function peopleReadAllowed(userId: string) {
  try {
    await rateLimit("people-read:" + userId, PEOPLE_READS_PER_HOUR, 3600);
    return true;
  } catch (e) {
    if (e instanceof HttpError && e.status === 429) return false;
    throw e;
  }
}
export async function requirePeopleRead(userId: string) {
  assert(await peopleReadAllowed(userId), 429, "You have looked through a lot of profiles. Try again in an hour.");
}
