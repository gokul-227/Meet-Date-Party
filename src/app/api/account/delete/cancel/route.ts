// POST /api/account/delete/cancel {email, code}: "sign in again to cancel". A pending-deletion account is
// suspended, so the normal sign-in refuses it; this endpoint verifies a one-time email code (requested with
// POST /api/auth/code/request), restores the account and starts a new session. UI: /account/restore.
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, audit, createSession, publicUser, rateLimit } from "@/lib/security";
import { clientIp, consumeCode, loginRateLimits } from "@/lib/login-code";
import { verifyMagicAuthCode, workosActive, WorkOSError } from "@/lib/workos";
import { cancelDeletion } from "@/lib/account/deletion";
import { handle, readJson } from "@/lib/account/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  email: z.email().max(254).transform((v) => v.trim().toLowerCase()),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
});
const NOTHING = "There is no pending deletion for this account, or its grace period has ended.";

export async function POST(req: Request) {
  return handle(req, "account/delete/cancel", async () => {
    const data = Body.parse(await readJson(req));
    for (const [key, max, win] of loginRateLimits("verify", data.email, clientIp(req))) await rateLimit(key, max, win);
    if (workosActive()) {
      try {
        const identity = await verifyMagicAuthCode(data.email, data.code);
        if (identity.email.trim().toLowerCase() !== data.email) throw new HttpError(400, "That code is invalid or has expired.");
      } catch (e) {
        if (e instanceof HttpError) throw e;
        if (e instanceof WorkOSError && e.status < 500) throw new HttpError(400, "That code is invalid or has expired. Request a new code.");
        throw new HttpError(503, "Sign-in is temporarily unavailable. Please try again shortly.");
      }
    } else await consumeCode(data.email, data.code);
    const user = await db.user.findUnique({ where: { email: data.email } });
    if (!user || !(await cancelDeletion(user.id))) throw new HttpError(409, NOTHING);
    const restored = await db.user.findUnique({ where: { id: user.id } });
    if (!restored || restored.suspended || restored.deletedAt || restored.deletionRequestedAt)
      throw new HttpError(403, "Deletion was canceled, but this account is still suspended. Contact support.");
    await createSession(restored.id);
    await audit(user.id, "account.login.restore", user.id);
    return NextResponse.json({ ok: true, ...publicUser(restored) });
  });
}
