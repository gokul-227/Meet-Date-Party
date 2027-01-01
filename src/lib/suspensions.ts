// Why an account is suspended, as told to the member, and their appeal against it.
// The reason is shown only after the member has proved their email address with a sign-in code. No email is sent.
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError, assert, hash, token } from "@/lib/security";
import { PERMISSIONS, STAFF_ROLES, type StaffRole } from "@/lib/admin/permissions";

type Tx = Prisma.TransactionClient;
const TOKEN_MINUTES = 60;
const APPEAL = "SUSPENSION_APPEAL";
/** A second reviewer gets an appeal first; after this long the person who decided may take it, so none gets stuck. */
export const SECOND_REVIEWER_DAYS = 7;

export const recordSuspension = (tx: Tx, userId: string, reason: string, actorId: string | null) =>
  tx.suspension.create({ data: { userId, reason: reason.trim().slice(0, 500), actorId } });

export const liftSuspensions = (tx: Tx, userId: string) =>
  tx.suspension.updateMany({ where: { userId, liftedAt: null }, data: { liftedAt: new Date() } });

/** One-hour key that lets a suspended member, who has no session, file the appeal. Only its hash is stored. */
async function appealToken(userId: string) {
  const value = token();
  await db.accountToken.deleteMany({ where: { userId, purpose: APPEAL } });
  await db.accountToken.create({ data: { userId, purpose: APPEAL, tokenHash: hash(value), expiresAt: new Date(Date.now() + TOKEN_MINUTES * 60_000) } });
  return value;
}

/** What a suspended member sees. Call only after they proved the address. */
export async function suspendedError(userId: string) {
  const current =
    (await db.suspension.findFirst({ where: { userId, liftedAt: null }, orderBy: { createdAt: "desc" } })) ??
    // Suspended before reasons were kept for members: they can still appeal.
    (await db.suspension.create({ data: { userId } }));
  return new HttpError(403, "This account is suspended.", {
    suspension: {
      reason: current.reason,
      appeal: !current.appealedAt ? "none" : !current.decision ? "waiting" : "upheld",
      note: current.decisionNote,
      token: current.appealedAt ? null : await appealToken(userId),
    },
  });
}

export async function appealSuspension(value: string, message: string) {
  await db.$transaction(async (tx) => {
    const key = await tx.accountToken.findUnique({ where: { tokenHash: hash(value) } });
    assert(key?.purpose === APPEAL && key.expiresAt > new Date(), 403, "This page has expired. Sign in with a new code to appeal.");
    const { userId } = key;
    const current = await tx.suspension.findFirst({ where: { userId, liftedAt: null }, orderBy: { createdAt: "desc" } });
    const done = current
      ? await tx.suspension.updateMany({
          where: { id: current.id, appealedAt: null, liftedAt: null, user: { suspended: true, deletedAt: null } },
          data: { appeal: message, appealedAt: new Date() },
        })
      : { count: 0 };
    assert(done.count, 409, "You have already appealed this decision, or your account is active again.");
    await tx.accountToken.deleteMany({ where: { id: key.id } });
    await tx.auditLog.create({ data: { actorId: userId, action: "suspension.appealed", targetId: userId } });
  });
}

/** Staff other than `me` who may decide appeals. */
export async function otherReviewers(me: Pick<User, "id">) {
  const allowed = STAFF_ROLES.slice(STAFF_ROLES.indexOf(PERMISSIONS["reports.manage"] as StaffRole));
  return db.user.count({
    where: {
      id: { not: me.id }, role: "ADMIN", suspended: false, deletedAt: null, emailVerifiedAt: { not: null },
      OR: [{ staffRole: { in: [...allowed] } }, { staffRole: null }],
    },
  });
}

/** True when `me` may also decide appeals against their own decisions: nobody else can. */
export const decidesAlone = async (me: Pick<User, "id">) => (await otherReviewers(me)) === 0;
export const waitedLongEnough = () => new Date(Date.now() - SECOND_REVIEWER_DAYS * 86_400_000);
