// Staff console sign-in step-up (F054). Signing in is not enough to open the staff console: the session must also
// confirm a fresh 6-digit code from the existing step-up flow (POST console/users/step-up, then console/session/verify).
// The confirmation is stored on the Session row, so it ends with the session (sign-out, expiry, "sign out everywhere")
// and lasts at most STAFF_SESSION_HOURS.
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const STAFF_SESSION_HOURS = 12;
const WINDOW_MS = STAFF_SESSION_HOURS * 3600_000;
export const STAFF_VERIFY_MESSAGE = "Confirm it’s you first: reload the staff console and enter the code we email you.";

const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex"); // same as security.hash

/** Always on in production. ADMIN_STEP_UP=off turns it off only for local development. */
export function staffStepUpRequired() {
  return process.env.NODE_ENV === "production" || process.env.ADMIN_STEP_UP !== "off";
}

/** True when the confirmation happened less than 12 hours ago (and not in the future). */
export function staffVerificationFresh(verifiedAt: Date | null | undefined, now = Date.now()) {
  if (!verifiedAt) return false;
  const age = now - verifiedAt.getTime();
  return age >= -60_000 && age < WINDOW_MS;
}

async function sessionToken() {
  return (await cookies()).get("fo_session")?.value;
}

/** Whether the current request's session may use the staff console. Only call it for staff users. */
export async function staffSessionFresh(): Promise<boolean> {
  if (!staffStepUpRequired()) return true;
  const value = await sessionToken();
  if (!value) return false;
  const session = await db.session.findUnique({ where: { tokenHash: tokenHash(value) }, select: { staffVerifiedAt: true, expiresAt: true } });
  return !!session && session.expiresAt > new Date() && staffVerificationFresh(session.staffVerifiedAt);
}

/** Records a confirmed code on the current session. Returns when console access ends. */
export async function markStaffSessionVerified(now = new Date()): Promise<Date | null> {
  const value = await sessionToken();
  if (!value) return null;
  const { count } = await db.session.updateMany({ where: { tokenHash: tokenHash(value), expiresAt: { gt: now } }, data: { staffVerifiedAt: now } });
  return count ? new Date(now.getTime() + WINDOW_MS) : null;
}
